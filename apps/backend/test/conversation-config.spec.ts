import { validateEnvironment } from '../src/config/env';
import { DisabledAiProvider } from '../src/infrastructure/ai-client/disabled-ai-provider';
describe('conversation settings',()=>{
 it('validates retention, lease, language and disabled processing',()=>{
  expect(validateEnvironment({}).CONVERSATION_MAX_TEXT_LENGTH).toBe(5000);
  expect(()=>validateEnvironment({AUDIO_RETENTION_HOURS:'0'})).toThrow();
  expect(()=>validateEnvironment({CONVERSATION_JOB_LEASE_MS:'100',CONVERSATION_JOB_TIMEOUT_MS:'100'})).toThrow();
  expect(()=>validateEnvironment({DEFAULT_LANGUAGE:'xx',SUPPORTED_LANGUAGES:'en,hi'})).toThrow();
  expect(()=>validateEnvironment({AI_PROCESSING_ENABLED:'true'})).toThrow();
 });
 it('does not fabricate provider output',async()=>{await expect(new DisabledAiProvider().extractFacts()).rejects.toThrow('disabled');});
});

 it('requires an explicitly configured AI service and database for the worker',()=>{
  expect(()=>validateEnvironment({NODE_ENV:'test',CONVERSATION_WORKER_ENABLED:'true'})).toThrow();
  expect(validateEnvironment({NODE_ENV:'test',CONVERSATION_WORKER_ENABLED:'true',AI_SERVICE_ENABLED:'true',AI_SERVICE_SECRET:'x'.repeat(32),DATABASE_URL:'postgresql://localhost/test'}).CONVERSATION_WORKER_ENABLED).toBe(true);
  expect(()=>validateEnvironment({NODE_ENV:'test',CONVERSATION_WORKER_ENABLED:'true',AI_SERVICE_ENABLED:'true',AI_SERVICE_SECRET:'x'.repeat(32),DATABASE_URL:'postgresql://localhost/test',AI_FACTS_TIMEOUT_MS:'80000',CONVERSATION_JOB_TIMEOUT_MS:'1000'})).toThrow();
 });
