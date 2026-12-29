import { Body, Controller, Get, Headers, Module, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import { UserRole } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser, AuthenticatedRequest } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateEvidenceMappingDto } from './dto/create-evidence-mapping.dto';
import { EvidenceQueryDto } from './dto/evidence-query.dto';
import { EvidenceService } from './evidence.service';
@ApiTags('evidence') @ApiBearerAuth() @Controller('cases/:caseId/evidence')
export class EvidenceController {
 constructor(private readonly service:EvidenceService) {}
 @Post('mappings') @Roles(UserRole.OWNER) @ApiHeader({name:'Idempotency-Key',required:true}) @Message('Pending evidence mapping created') create(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Body() dto:CreateEvidenceMappingDto,@Headers('idempotency-key') key:string|undefined,@Req() req:AuthenticatedRequest) {return this.service.createMapping(user,caseId,dto,key,String(req.id));}
 @Get('checklist') @Message('Evidence checklist retrieved') @ApiOperation({summary:'Read pending mappings; verified evaluation unavailable'}) checklist(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string) {return this.service.checklist(user,caseId);}
 @Get() @Message('Evidence retrieved successfully') list(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Query() query:EvidenceQueryDto) {return this.service.list(user,caseId,query);}
 @Get(':evidenceId') @Message('Evidence retrieved successfully') get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Param('evidenceId',ParseUUIDPipe) id:string) {return this.service.get(user,caseId,id);}
}
@Module({controllers:[EvidenceController],providers:[EvidenceService]}) export class EvidenceModule {}
