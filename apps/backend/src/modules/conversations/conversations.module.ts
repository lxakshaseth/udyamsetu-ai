import { Body, Controller, Get, Headers, HttpCode, Module, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import { CurrentUser, AuthenticatedRequest } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateTextTurnDto } from './dto/create-text-turn.dto';
import { ConversationQueryDto } from './dto/conversation-query.dto';
import { ConversationContextService } from './services/conversation-context.service';
import { ConversationRecommendationService } from './services/conversation-recommendation.service';
import { ConversationQuestionRegistry } from './services/conversation-question.registry';
import { ConversationPreviewService } from './services/conversation-preview.service';
import { ConversationWorker } from './services/conversation-worker.service';
import { FactFieldRegistry } from '../facts/registry/fact-field.registry';
import { AiModule } from '../ai/ai.module';
import { ConversationsService } from './conversations.service';
@ApiTags('conversations') @ApiBearerAuth() @Controller('cases/:caseId/turns')
export class ConversationsController {
 constructor(private readonly service:ConversationsService,private readonly preview:ConversationPreviewService) {}
 @Post() @HttpCode(202) @Roles(UserRole.OWNER) @Message('Message received successfully') @ApiHeader({name:'Idempotency-Key',required:true}) @ApiOperation({summary:'Queue a text message for configured processing'})
 submit(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Body() dto:CreateTextTurnDto,@Headers('idempotency-key') key:string|undefined,@Req() req:AuthenticatedRequest) {return this.service.submit(user,caseId,dto,key,String(req.id));}
 @Get() @Message('Conversation retrieved successfully') history(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Query() query:ConversationQueryDto) {return this.service.history(user,caseId,query);}
 @Get(':turnId/recommendation') @Roles(UserRole.OWNER) @Message('Conversation recommendation retrieved') @ApiOperation({summary:'Get a reviewed training conversation recommendation'}) recommendation(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Param('turnId',ParseUUIDPipe) turnId:string) {return this.preview.preview(user,caseId,turnId);}
 @Get(':turnId') @Message('Turn retrieved successfully') get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Param('turnId',ParseUUIDPipe) turnId:string) {return this.service.get(user,caseId,turnId);}
}
@Module({imports:[AiModule],controllers:[ConversationsController],providers:[ConversationsService,ConversationContextService,ConversationRecommendationService,ConversationQuestionRegistry,ConversationPreviewService,ConversationWorker,FactFieldRegistry],exports:[ConversationRecommendationService]}) export class ConversationsModule {}
