import { Controller, Get, Module, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DocumentQueryDto } from './dto/document-query.dto';
import { DocumentValidationService } from './services/document-validation.service';
import { DocumentsService } from './documents.service';
@ApiTags('documents') @ApiBearerAuth() @Controller('cases/:caseId/documents')
export class DocumentsController {
 constructor(private readonly service:DocumentsService) {}
 @Get() @Message('Documents retrieved successfully') @ApiOperation({summary:'List owner-scoped document metadata'}) list(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Query() query:DocumentQueryDto) { return this.service.list(user,caseId,query); }
 @Get(':documentId') @Message('Document retrieved successfully') @ApiOperation({summary:'Get owner-scoped document metadata'}) get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Param('documentId',ParseUUIDPipe) documentId:string) { return this.service.get(user,caseId,documentId); }
}
@Module({controllers:[DocumentsController],providers:[DocumentsService,DocumentValidationService]}) export class DocumentsModule {}
