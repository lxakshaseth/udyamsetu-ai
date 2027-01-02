import { Controller, Get, Module, Param, ParseUUIDPipe } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import type { Environment } from '../../config/env';
import { AiClientService } from './ai-client.service';
import { ConversationAiClientService } from './conversation-ai-client.service';
import { RetrievalAiClientService } from './retrieval-ai-client.service';
import { SchemeEvidenceRepository } from './scheme-evidence.repository';
import { SchemeRecommendationStatusService } from './scheme-recommendation-status.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
@ApiTags('AI') @ApiBearerAuth() @Controller('ai')
export class AiStatusController {
 constructor(private readonly config:ConfigService<Environment,true>) {}
 @Get('status') @Message('AI integration status retrieved') @ApiOperation({summary:'Get AI configuration status; remote connectivity is not checked'})
 status() {
  const configured=this.config.get('AI_SERVICE_ENABLED',{infer:true});
  return {status:configured?'UNVERIFIED':'DISABLED',configured,processingAvailable:false};
 }
}
@ApiTags('AI') @ApiBearerAuth() @Controller('cases/:caseId/schemes/:schemeVersionId/recommendation-status')
export class SchemeRecommendationStatusController {
 constructor(private readonly service:SchemeRecommendationStatusService) {}
 @Get() @Roles(UserRole.OWNER) @Message('Scheme recommendation status retrieved') @ApiOperation({summary:'Get unevaluated scheme recommendation status; development only'})
 get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Param('schemeVersionId',ParseUUIDPipe) schemeVersionId:string) {return this.service.get(user,caseId,schemeVersionId);}
}
@Module({controllers:[AiStatusController,SchemeRecommendationStatusController],providers:[AiClientService,ConversationAiClientService,RetrievalAiClientService,SchemeEvidenceRepository,SchemeRecommendationStatusService],exports:[AiClientService,ConversationAiClientService,RetrievalAiClientService,SchemeEvidenceRepository]})
export class AiModule {}
