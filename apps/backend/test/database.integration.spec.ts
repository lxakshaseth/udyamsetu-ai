import { PrismaClient, Prisma } from '@prisma/client';
import { advanceCaseRevision } from '../src/infrastructure/database/revision';
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('TEST_DATABASE_URL must point to a separately provisioned isolated test database');
const db = new PrismaClient({datasources:{db:{url}}});
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
afterAll(async () => { await db.$disconnect(); });
describe('isolated PostgreSQL integration', () => {
  it('connects and preserves the F1 revision fixtures', async () => { expect(await db.$queryRaw`SELECT 1 AS ok`).toEqual([{ok:1}]); const e=await db.evaluation.findUniqueOrThrow({where:{id:id(72)}}); expect(e.route).toBe('B'); expect(e.isReady).toBe(false); expect(e.missingRequirements).toEqual(['D2','L1']); });
  it('stores a ready first revision and a superseded draft', async () => { const e=await db.evaluation.findUniqueOrThrow({where:{id:id(71)}}); expect(e.isReady).toBe(true); expect((await db.export.findUniqueOrThrow({where:{id:id(80)}})).supersededAt).not.toBeNull(); });
  it('rejects negative revision updates', async () => { await expect(db.case.update({where:{id:id(50)},data:{currentRevision:-1}})).rejects.toThrow(); });
  it('rejects duplicate revisions and immutable snapshot updates', async () => { await expect(db.caseVersion.create({data:{caseId:id(50),revision:0,rulesetId:id(30),actorId:id(1),confirmedFacts:{},evidenceSnapshot:[],changeReason:'duplicate',changeSummary:{}}})).rejects.toThrow(); await expect(db.caseVersion.update({where:{caseId_revision:{caseId:id(50),revision:0}},data:{changeReason:'changed'}})).rejects.toThrow(); });
  it('rolls back transactions', async () => { await expect(db.$transaction(async tx => { await tx.user.update({where:{id:id(1)},data:{fullName:'rollback'}}); throw new Error('rollback'); })).rejects.toThrow('rollback'); expect((await db.user.findUniqueOrThrow({where:{id:id(1)}})).fullName).not.toBe('rollback'); });
  it('rejects stale optimistic revisions and rolls back an advance', async () => { await expect(db.$transaction(async tx => { expect(await advanceCaseRevision(tx, id(50), 2)).toBe(3); await expect(advanceCaseRevision(tx, id(50), 2)).rejects.toThrow('Case revision conflict'); throw new Error('rollback revision'); })).rejects.toThrow('rollback revision'); expect((await db.case.findUniqueOrThrow({where:{id:id(50)}})).currentRevision).toBe(2); });
  it('rejects invalid foreign keys', async () => { await expect(db.$executeRaw(Prisma.sql`INSERT INTO app.sites (id, case_id, site_reference, site_name, site_type, is_active, classification_status, created_revision, created_at, updated_at) VALUES (${id(999)}::uuid, ${id(998)}::uuid, 'x', 'x', 'x', true, 'x', 0, now(), now())`)).rejects.toThrow(); });
});
