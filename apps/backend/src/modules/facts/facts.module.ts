import { Body, Controller, Get, Headers, Module, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import { CurrentUser, AuthenticatedRequest } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateFactProposalDto, FactBatchDto } from './dto/fact.dto';
import { FactFieldRegistry } from './registry/fact-field.registry';
import { FactsService } from './facts.service';
@ApiTags('facts') @ApiBearerAuth() @Controller('cases/:caseId/facts')
export class FactsController {
 constructor(private readonly service:FactsService) {}
 @Get() @Message('Business facts retrieved successfully') @ApiOperation({summary:'Read owner-scoped facts and unresolved candidates'}) get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string) {return this.service.get(user,caseId);}
 @Get('candidates') @Message('Candidate facts retrieved') async candidates(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string) {return (await this.service.get(user,caseId)).pendingCandidates;}
 @Post('proposals') @Roles(UserRole.OWNER) @ApiHeader({name:'Idempotency-Key',required:true}) @Message('Business information proposed') @ApiOperation({summary:'Create a manual training fact candidate'}) propose(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Body() dto:CreateFactProposalDto,@Headers('idempotency-key') key:string|undefined,@Req() req:AuthenticatedRequest) {return this.service.propose(user,caseId,dto,key,String(req.id));}
 @Patch() @Roles(UserRole.OWNER) @ApiHeader({name:'Idempotency-Key',required:true}) @Message('Fact actions processed') @ApiOperation({summary:'Confirm, correct or reject manual candidates'}) batch(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Body() dto:FactBatchDto,@Headers('idempotency-key') key:string|undefined,@Req() req:AuthenticatedRequest) {return this.service.batch(user,caseId,dto,key,String(req.id));}
}
@Module({controllers:[FactsController],providers:[FactsService,FactFieldRegistry]}) export class FactsModule {}
