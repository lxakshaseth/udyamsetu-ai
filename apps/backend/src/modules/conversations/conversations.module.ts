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
import { ConversationsService } from './conversations.service';
@ApiTags('conversations') @ApiBearerAuth() @Controller('cases/:caseId/turns')
export class ConversationsController {
 constructor(private readonly service:ConversationsService) {}
 @Post() @HttpCode(202) @Roles(UserRole.OWNER) @Message('Message received successfully') @ApiHeader({name:'Idempotency-Key',required:true}) @ApiOperation({summary:'Queue a text message; AI processing is disabled'})
 submit(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Body() dto:CreateTextTurnDto,@Headers('idempotency-key') key:string|undefined,@Req() req:AuthenticatedRequest) {return this.service.submit(user,caseId,dto,key,String(req.id));}
 @Get() @Message('Conversation retrieved successfully') history(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Query() query:ConversationQueryDto) {return this.service.history(user,caseId,query);}
 @Get(':turnId') @Message('Turn retrieved successfully') get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Param('turnId',ParseUUIDPipe) turnId:string) {return this.service.get(user,caseId,turnId);}
}
@Module({controllers:[ConversationsController],providers:[ConversationsService,ConversationContextService]}) export class ConversationsModule {}
