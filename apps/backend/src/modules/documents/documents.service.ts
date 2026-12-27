import { Injectable } from '@nestjs/common';
import { DocumentStatus, Prisma } from '@prisma/client';
import { basename, win32 } from 'node:path';
import { ApplicationException, ErrorCode } from '../../common/http';
import { privateDocumentCaseScope } from '../../common/utils/private-document-scope';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DocumentQueryDto } from './dto/document-query.dto';
const select={id:true,originalFileName:true,documentType:true,mimeType:true,fileSize:true,status:true,pageCount:true,createdAt:true,evidence_documentId:{select:{id:true,requirementCode:true,siteId:true,status:true}}} satisfies Prisma.DocumentSelect;
type DocumentRow=Prisma.DocumentGetPayload<{select:typeof select}>;
function format(row:DocumentRow) { return {id:row.id,fileName:basename(win32.basename(row.originalFileName)),documentType:row.documentType,mimeType:row.mimeType,fileSize:row.fileSize<=BigInt(Number.MAX_SAFE_INTEGER) ? Number(row.fileSize) : row.fileSize.toString(),status:row.status,pageCount:row.pageCount,createdAt:row.createdAt,linkedEvidence:row.evidence_documentId}; }
@Injectable()
export class DocumentsService {
 constructor(private readonly prisma:PrismaService) {}
 async list(user:AuthenticatedUser,caseId:string,q:DocumentQueryDto) {
  const scope=privateDocumentCaseScope(user); const parent=await this.prisma.case.findFirst({where:{id:caseId,...scope},select:{id:true}});
  if(!parent) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
  const evidenceFilter=q.siteId||q.requirementCode ? {evidence_documentId:{some:{...(q.siteId?{siteId:q.siteId}:{}),...(q.requirementCode?{requirementCode:q.requirementCode}:{})}}}:{};
  const rows=await this.prisma.document.findMany({where:{caseId,caseIdRelation:scope,deletedAt:null,status:{not:DocumentStatus.DELETED},...(q.documentType?{documentType:q.documentType}:{}),...(q.status?{AND:[{status:q.status}]}:{}),...(q.search?{originalFileName:{contains:q.search,mode:'insensitive'}}:{}),...evidenceFilter},select,orderBy:[{[q.sortBy]:q.sortOrder},{id:q.sortOrder}],skip:(q.page-1)*q.limit,take:q.limit});
  return rows.map(format);
 }
 async get(user:AuthenticatedUser,caseId:string,id:string) {
  const row=await this.prisma.document.findFirst({where:{id,caseId,caseIdRelation:privateDocumentCaseScope(user),deletedAt:null,status:{not:DocumentStatus.DELETED}},select});
  if(!row) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Document not found'); return format(row);
 }
}
