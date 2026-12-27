import { Injectable } from '@nestjs/common';
import { CaseStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
export type CaseAction = 'read' | 'review' | 'owner-write';
@Injectable()
export class CaseAccessPolicy {
  constructor(private readonly prisma: PrismaService) {}
  async permits(user: AuthenticatedUser, caseId: string, action: CaseAction, now = new Date()): Promise<boolean> {
    if (user.role === UserRole.OWNER) return action !== 'review' && !!(await this.prisma.case.findFirst({where:{id:caseId,ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}},select:{id:true}}));
    if (user.role !== UserRole.REVIEWER || action === 'owner-write') return false;
    return !!(await this.prisma.assignment.findFirst({where:{caseId,reviewerId:user.id,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],caseIdRelation:{deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}}},select:{id:true}}));
  }
}
