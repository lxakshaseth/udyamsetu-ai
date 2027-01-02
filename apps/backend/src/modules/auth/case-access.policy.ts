import { Injectable } from '@nestjs/common';
import { CaseStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
export type CaseAction = 'read' | 'review' | 'owner-write';
@Injectable()
export class CaseAccessPolicy {
  constructor(private readonly prisma:PrismaService) {}
  async permits(user:AuthenticatedUser,caseId:string,action:CaseAction):Promise<boolean> {
    // Reviewer access remains unavailable until issue-level scope and relevance are enforced.
    if(user.role!==UserRole.OWNER || action==='review') return false;
    return !!(await this.prisma.case.findFirst({where:{id:caseId,ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}},select:{id:true}}));
  }
}
