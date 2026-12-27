import { Prisma } from '@prisma/client';
import { mapPrismaError } from '../src/infrastructure/database/prisma-error.mapper';
describe('database error mapping', () => {
  it.each([['P2002',409],['P2003',422],['P2025',404],['P2034',409],['P2024',503]])('sanitizes %s', (code,status) => { const error = new Prisma.PrismaClientKnownRequestError('secret sql and credentials', {code,clientVersion:'test'}); const mapped=mapPrismaError(error); expect(mapped?.getStatus()).toBe(status); expect(JSON.stringify(mapped?.getResponse())).not.toContain('secret'); });
});
