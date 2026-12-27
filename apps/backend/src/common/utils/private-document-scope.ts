import { CaseStatus, Prisma, UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../../modules/auth/interfaces/authenticated-user.interface';
/** Document-level reviewer relevance is not implemented, so reads fail closed for non-owners. */
export function privateDocumentCaseScope(user:AuthenticatedUser):Prisma.CaseWhereInput {
 const base:Prisma.CaseWhereInput={deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}};
 return user.role===UserRole.OWNER ? {...base,ownerId:user.id} : {...base,OR:[]};
}
