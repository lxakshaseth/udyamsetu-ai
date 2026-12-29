import { Controller, Get, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import type { Environment } from '../../config/env';
import { AiClientService } from './ai-client.service';
@ApiTags('AI') @ApiBearerAuth() @Controller('ai')
export class AiStatusController {
 constructor(private readonly config:ConfigService<Environment,true>) {}
 @Get('status') @Message('AI integration status retrieved') @ApiOperation({summary:'Get AI configuration status; remote connectivity is not checked'})
 status() {
  const configured=this.config.get('AI_SERVICE_ENABLED',{infer:true});
  return {status:configured?'UNVERIFIED':'DISABLED',configured,processingAvailable:false};
 }
}
@Module({controllers:[AiStatusController],providers:[AiClientService],exports:[AiClientService]})
export class AiModule {}
