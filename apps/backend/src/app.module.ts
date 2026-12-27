import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { validateEnvironment, Environment } from './config/env';
import { ResponseInterceptor } from './common/http';
import { DatabaseModule } from './infrastructure/database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { CasesModule } from './modules/cases/cases.module';
import { JourneysModule } from './modules/journeys/journeys.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { EvidenceModule } from './modules/evidence/evidence.module';
import { FactsModule } from './modules/facts/facts.module';
import { HealthModule } from './modules/health/health.module';
@Module({imports:[ConfigModule.forRoot({isGlobal:true,ignoreEnvFile:process.env.NODE_ENV==='test',validate:validateEnvironment}),LoggerModule.forRootAsync({inject:[ConfigService],useFactory:(config:ConfigService<Environment,true>) => ({pinoHttp:{level:config.get('LOG_LEVEL',{infer:true}),genReqId:(req,res) => { const v=req.headers['x-request-id']; const id=typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(v) ? v : randomUUID(); res.setHeader('X-Request-ID',id); return id; },serializers:{req:(req:{id:string;method:string}) => ({id:req.id,method:req.method}),res:(res:{statusCode:number}) => ({statusCode:res.statusCode})},customProps:() => ({environment:config.get('NODE_ENV',{infer:true})}),redact:{paths:['req.headers.authorization','req.headers.cookie','password','accessToken','refreshToken','apiKey','databaseUrl'],censor:'[REDACTED]'},...(config.get('NODE_ENV',{infer:true}) === 'development' ? {transport:{target:'pino-pretty',options:{colorize:true}}} : {})}})}),ThrottlerModule.forRootAsync({inject:[ConfigService],useFactory:(config:ConfigService<Environment,true>) => [{ttl:config.get('THROTTLE_TTL_MS',{infer:true}),limit:config.get('THROTTLE_LIMIT',{infer:true})}]}),DatabaseModule,AuthModule,HealthModule,CasesModule,JourneysModule,ConversationsModule,JobsModule,DocumentsModule,EvidenceModule,FactsModule],providers:[{provide:APP_GUARD,useClass:ThrottlerGuard},{provide:APP_INTERCEPTOR,useClass:ResponseInterceptor}]}) export class AppModule {}
