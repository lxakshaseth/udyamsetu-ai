import { ConfigService } from '@nestjs/config';
import { Environment, validateEnvironment } from '../../config/env';
import { AiStatusController } from './ai.module';
describe('AI status',()=>{
 it('does not claim availability when the service is configured',()=>{
  const c=new ConfigService<Environment,true>(validateEnvironment({AI_SERVICE_ENABLED:'true',AI_SERVICE_SECRET:'a'.repeat(32)}));
  expect(new AiStatusController(c).status()).toEqual({status:'UNVERIFIED',configured:true,processingAvailable:false});
 });
 it('reports disabled by default',()=>{
  const c=new ConfigService<Environment,true>(validateEnvironment({}));
  expect(new AiStatusController(c).status()).toEqual({status:'DISABLED',configured:false,processingAvailable:false});
 });
});
