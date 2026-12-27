import { Body, Controller, Get, Headers, Module, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, AuthenticatedRequest } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Message } from '../../common/http';
import { PaginationDto } from './dto/pagination.dto';
import { CreateCaseDto } from './dto/create-case.dto';
import { CasesService } from './cases.service';
@ApiTags('cases') @ApiBearerAuth() @Controller('cases')
export class CasesController {
 constructor(private readonly cases:CasesService) {}
 @Get() @Roles(UserRole.OWNER) @Message('Cases retrieved successfully') list(@CurrentUser() user:AuthenticatedUser,@Query() page:PaginationDto) { return this.cases.list(user,page.page,page.limit); }
 @Get(':id/history') @Message('Case history retrieved') history(@CurrentUser() user:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Query() page:PaginationDto) { return this.cases.history(user,id,page.page,page.limit); }
 @Get(':id/history/:revision') @Message('Revision retrieved') revision(@CurrentUser() user:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Param('revision',ParseIntPipe) revision:number) { return this.cases.revision(user,id,revision); }
 @Get(':id/compare') @Message('Revisions compared successfully') compare(@CurrentUser() user:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Query('from',ParseIntPipe) from:number,@Query('to',ParseIntPipe) to:number) { return this.cases.compare(user,id,from,to); }
 @Get(':id/progress') @Message('Application progress retrieved') progress(@CurrentUser() user:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) { return this.cases.progress(user,id); }
 @Get(':id') @Message('Case retrieved successfully') get(@CurrentUser() user:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) { return this.cases.get(user,id); }
 @Post() @Roles(UserRole.OWNER) @ApiHeader({name:'Idempotency-Key',required:true}) @ApiOperation({summary:'Create a fictional training case'}) @Message('Application case created successfully')
 create(@CurrentUser() user:AuthenticatedUser,@Body() dto:CreateCaseDto,@Headers('idempotency-key') key:string | undefined,@Req() req:AuthenticatedRequest) { return this.cases.create(user.id,dto,key,String(req.id)); }
}
@Module({controllers:[CasesController],providers:[CasesService],exports:[CasesService]}) export class CasesModule {}
