import { ConfigService } from '@nestjs/config';
import { DatabaseHealthIndicator } from '../src/infrastructure/database/database-health.indicator';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { Environment, validateEnvironment } from '../src/config/env';

describe('bounded database readiness',()=>{
 afterEach(()=>jest.useRealTimers());
 const create=(checkConnection:()=>Promise<void>,timeout='50')=>new DatabaseHealthIndicator({checkConnection} as PrismaService,new ConfigService<Environment,true>(validateEnvironment({DATABASE_HEALTH_TIMEOUT_MS:timeout})));
 it('reports a successful probe and a rejected probe',async()=>{
  expect(await create(async()=>{}).isAvailable()).toBe(true);
  expect(await create(async()=>{throw new Error('database secret');}).isAvailable()).toBe(false);
 });
 it('times out and coalesces hanging probes until they settle',async()=>{
  jest.useFakeTimers(); let finish!:()=>void;
  const check=jest.fn().mockImplementationOnce(()=>new Promise<void>(resolve=>{finish=resolve;})).mockResolvedValue(undefined);
  const indicator=create(check); const first=indicator.isAvailable(),second=indicator.isAvailable();
  await jest.advanceTimersByTimeAsync(50);
  expect(await first).toBe(false); expect(await second).toBe(false); expect(check).toHaveBeenCalledTimes(1);
  finish(); await jest.advanceTimersByTimeAsync(0);
  expect(await indicator.isAvailable()).toBe(true); expect(check).toHaveBeenCalledTimes(2);
 });
 it('validates timeout bounds',()=>{
  expect(()=>validateEnvironment({DATABASE_HEALTH_TIMEOUT_MS:'0'})).toThrow();
  expect(()=>validateEnvironment({DATABASE_HEALTH_TIMEOUT_MS:'30001'})).toThrow();
 });
});
