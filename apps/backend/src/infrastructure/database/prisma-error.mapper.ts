import { Prisma } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../common/http';
export function mapPrismaError(error: unknown): ApplicationException | undefined {
  if (error instanceof Prisma.PrismaClientInitializationError) return new ApplicationException(503, ErrorCode.DATABASE_UNAVAILABLE, 'Database unavailable');
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return undefined;
  switch (error.code) {
    case 'P2002': return new ApplicationException(409, ErrorCode.BAD_REQUEST, 'Record conflicts with an existing record');
    case 'P2003': return new ApplicationException(422, ErrorCode.VALIDATION_ERROR, 'Invalid relationship');
    case 'P2025': return new ApplicationException(404, ErrorCode.RESOURCE_NOT_FOUND, 'Resource not found');
    case 'P2034': return new ApplicationException(409, ErrorCode.REVISION_CONFLICT, 'Transaction conflict');
    case 'P1001': case 'P2024': return new ApplicationException(503, ErrorCode.DATABASE_UNAVAILABLE, 'Database unavailable');
    default: return undefined;
  }
}
