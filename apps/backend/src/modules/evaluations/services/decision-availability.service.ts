import { Injectable } from '@nestjs/common';
import { JobStatus, JobType } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../../common/http';
import { privateDocumentCaseScope } from '../../../common/utils/private-document-scope';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
/** Fail closed until saved decisions have source, evidence and freshness verification. */
@Injectable()
export class DecisionAvailabilityService {
 constructor(private readonly prisma:PrismaService) {}
 async get(user:AuthenticatedUser,caseId:string) {
  const scope=privateDocumentCaseScope(user);
  const c=await this.prisma.case.findFirst({where:{id:caseId,...scope},select:{currentRevision:true,activeRulesetId:true,journeyIdRelation:{select:{isTraining:true}},activeRulesetIdRelation:{select:{version:true}}}});
  if(!c) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
  const job=await this.prisma.job.findFirst({where:{caseId,inputRevision:c.currentRevision,type:JobType.EVALUATION,status:{in:[JobStatus.PENDING,JobStatus.PROCESSING]},caseIdRelation:{...scope,currentRevision:c.currentRevision,activeRulesetId:c.activeRulesetId}},select:{id:true}});
  return {caseId,revision:c.currentRevision,rulesetVersion:c.activeRulesetIdRelation.version,isTraining:c.journeyIdRelation.isTraining,evaluationStatus:job?'PENDING':'UNAVAILABLE',route:null,readiness:null,ready:null};
 }
}
