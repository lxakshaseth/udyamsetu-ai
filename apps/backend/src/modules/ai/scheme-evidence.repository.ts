import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../common/http';
import { privateDocumentCaseScope } from '../../common/utils/private-document-scope';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { matchesOfficialSourcePolicy } from './source-authority';

/** Read-only evidence lookup; this does not certify an eligibility assessment. */
@Injectable()
export class SchemeEvidenceRepository {
 constructor(private readonly prisma:PrismaService) {}
 async load(user:AuthenticatedUser,caseId:string,schemeVersionId:string,now:Date,officialHosts:readonly string[]=[]) {
  if(!Number.isFinite(now.getTime())) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'Invalid time');
  const scope=privateDocumentCaseScope(user);
  return this.prisma.$transaction(async tx=>{
   const item=await tx.case.findFirst({where:{id:caseId,...scope},select:{currentRevision:true,activeRulesetId:true}});
   if(!item) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   const version=await tx.schemeVersion.findFirst({
    where:{id:schemeVersionId,published:true,active:true,effectiveFrom:{lte:now},OR:[{effectiveUntil:null},{effectiveUntil:{gt:now}}],
     assessments:{some:{evaluation:{caseId,revision:item.currentRevision,rulesetId:item.activeRulesetId}}}},
    select:{id:true,schemeId:true,version:true,sources:{take:26,select:{source:{select:{id:true,version:true,reviewStatus:true,isTraining:true,sourceUrl:true,effectiveFrom:true,effectiveUntil:true,passage_sourceId:{take:26,select:{id:true,excerpt:true},orderBy:{id:'asc'}}}}},orderBy:{sourceId:'asc'}}},
   });
   if(!version) return {revision:item.currentRevision,eligibility:'UNKNOWN' as const,passages:[]};
   if(version.sources.length>25) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Too many sources');
   const passages=version.sources.flatMap(({source})=>{
    if(source.reviewStatus!=='REVIEWED' || source.effectiveFrom>now || (source.effectiveUntil && source.effectiveUntil<=now)) return [];
    const matchesOfficialPolicy=matchesOfficialSourcePolicy(source,officialHosts,now);
    return source.passage_sourceId.map(passage=>({passageId:passage.id,sourceId:source.id,sourceVersion:source.version,excerpt:passage.excerpt,matchesOfficialPolicy}));
   });
   if(passages.length>25 || passages.some(p=>p.excerpt.length>4000)) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Too many passages');
   return {revision:item.currentRevision,schemeId:version.schemeId,schemeVersion:version.version,eligibility:'UNKNOWN' as const,passages};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }

 /** Re-read owner-scoped records; verifies an exact extract, not a paraphrase or official status. */
 async verifyCitation(user:AuthenticatedUser,caseId:string,schemeVersionId:string,expectedRevision:number,passageId:string,sourceVersion:string,excerpt:string,now:Date,officialHosts:readonly string[]):Promise<boolean> {
  if(!Number.isSafeInteger(expectedRevision) || expectedRevision<0 || !excerpt.trim()) return false;
  const snapshot=await this.load(user,caseId,schemeVersionId,now,officialHosts);
  return snapshot.revision===expectedRevision && snapshot.passages.some(p=>p.passageId===passageId && p.sourceVersion===sourceVersion && p.excerpt===excerpt && p.matchesOfficialPolicy);
 }
}
