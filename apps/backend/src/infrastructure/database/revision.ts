import { Prisma } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../common/http';
/** Call inside the transaction that creates the matching snapshot and audit records. */
export async function advanceCaseRevision(tx: Prisma.TransactionClient, caseId: string, expected: number): Promise<number> {
  const result = await tx.case.updateMany({ where: { id: caseId, currentRevision: expected }, data: { currentRevision: { increment: 1 } } });
  if (result.count !== 1) throw new ApplicationException(409, ErrorCode.REVISION_CONFLICT, 'Case revision conflict');
  return expected + 1;
}
