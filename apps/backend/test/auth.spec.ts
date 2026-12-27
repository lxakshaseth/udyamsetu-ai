import { UserRole, UserStatus } from '@prisma/client';
import { CaseAccessPolicy } from '../src/modules/auth/case-access.policy';
import type { PrismaService } from '../src/infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/authenticated-user.interface';
import { validateEnvironment } from '../src/config/env';
const user = (role:UserRole): AuthenticatedUser => ({id:'user',authUserId:'auth',email:null,fullName:'Test',preferredLanguage:'en',role,status:UserStatus.ACTIVE,sessionId:'session'});
describe('authorization policy', () => {
 const findCase=jest.fn(), findAssignment=jest.fn();
 const prisma={case:{findFirst:findCase},assignment:{findFirst:findAssignment}} as unknown as PrismaService;
 const policy=new CaseAccessPolicy(prisma);
 beforeEach(() => { jest.resetAllMocks(); });
 it('checks owner identity and never permits reviewer actions for owners', async () => { findCase.mockResolvedValue({id:'case'}); expect(await policy.permits(user(UserRole.OWNER),'case','read')).toBe(true); expect(findCase.mock.calls[0][0].where.ownerId).toBe('user'); expect(await policy.permits(user(UserRole.OWNER),'case','review')).toBe(false); });
 it('checks active assignments and does not grant owner writes', async () => { findAssignment.mockResolvedValue(null); const now=new Date(); expect(await policy.permits(user(UserRole.REVIEWER),'case','read',now)).toBe(false); expect(findAssignment.mock.calls[0][0].where).toMatchObject({reviewerId:'user',revokedAt:null,validFrom:{lte:now}}); expect(await policy.permits(user(UserRole.REVIEWER),'case','owner-write')).toBe(false); });
 it('denies rule maintainers access to private cases', async () => { expect(await policy.permits(user(UserRole.RULE_MAINTAINER),'case','read')).toBe(false); expect(findCase).not.toHaveBeenCalled(); });
});
describe('authentication configuration', () => {
 it('rejects insecure production cookies', () => expect(() => validateEnvironment({NODE_ENV:'production'})).toThrow());
 it('fails closed when unfinished Google authentication is enabled', () => expect(() => validateEnvironment({GOOGLE_AUTH_ENABLED:'true',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test'})).toThrow());
 it('rejects partial provider configuration', () => expect(() => validateEnvironment({SUPABASE_URL:'https://example.supabase.co'})).toThrow());
 it('rejects a forged verification endpoint', () => expect(() => validateEnvironment({SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test',SUPABASE_JWKS_URL:'https://evil.example/jwks'})).toThrow());
});
