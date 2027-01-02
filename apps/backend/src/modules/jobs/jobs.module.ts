import { Controller, Get, Module, Optional, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/env';
import { ApplicationException, ErrorCode, Message } from '../../common/http';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { privateDocumentCaseScope } from '../../common/utils/private-document-scope';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
@ApiTags('jobs') @ApiBearerAuth() @Controller('jobs')
export class JobsController {
 constructor(private readonly prisma:PrismaService,@Optional() private readonly config?:ConfigService<Environment,true>) {}
 @Get(':jobId') @Message('Job status retrieved') @ApiOperation({summary:'Get sanitized job status'})
 async get(@CurrentUser() user:AuthenticatedUser,@Param('jobId',ParseUUIDPipe) id:string) {
  const scope=privateDocumentCaseScope(user);
  const job=await this.prisma.job.findFirst({where:{id,caseIdRelation:scope},select:{id:true,type:true,status:true,turnId:true,attemptCount:true,createdAt:true}});
  if(!job) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Job not found'); return {jobId:job.id,type:job.type,status:job.status,turnId:job.turnId,attemptCount:job.attemptCount,createdAt:job.createdAt,processingAvailable:false,processingConfigured:job.type==='FACT_EXTRACTION' && this.config?.get('CONVERSATION_WORKER_ENABLED',{infer:true})===true,retryAllowed:false};
 }
}
@Module({controllers:[JobsController]}) export class JobsModule {}
