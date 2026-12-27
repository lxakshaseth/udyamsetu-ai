import { Controller, Get, Module, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CaseStatus, Prisma, UserRole } from '@prisma/client';
import { ApplicationException, ErrorCode, Message } from '../../common/http';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
@ApiTags('jobs') @ApiBearerAuth() @Controller('jobs')
export class JobsController {
 constructor(private readonly prisma:PrismaService) {}
 @Get(':jobId') @Message('Job status retrieved') @ApiOperation({summary:'Get sanitized job status'})
 async get(@CurrentUser() user:AuthenticatedUser,@Param('jobId',ParseUUIDPipe) id:string) {
  const now=new Date(); const base:Prisma.CaseWhereInput={deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}};
  const scope:Prisma.CaseWhereInput=user.role===UserRole.OWNER ? {...base,ownerId:user.id} : user.role===UserRole.REVIEWER ? {...base,assignment_caseId:{some:{reviewerId:user.id,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}}} : {...base,OR:[]};
  const job=await this.prisma.job.findFirst({where:{id,caseIdRelation:scope},select:{id:true,type:true,status:true,turnId:true,attemptCount:true,createdAt:true}});
  if(!job) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Job not found'); return {jobId:job.id,type:job.type,status:job.status,turnId:job.turnId,attemptCount:job.attemptCount,createdAt:job.createdAt,processingAvailable:false,retryAllowed:false};
 }
}
@Module({controllers:[JobsController]}) export class JobsModule {}
