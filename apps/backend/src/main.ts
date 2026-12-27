import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';
import type { Environment } from './config/env';
async function bootstrap(): Promise<void> { const app = await NestFactory.create(AppModule,{bufferLogs:true,bodyParser:false}); app.useLogger(app.get(Logger)); setupApp(app); await app.listen(app.get(ConfigService<Environment,true>).get('PORT',{infer:true})); }
void bootstrap();
