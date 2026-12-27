import { UserRole, UserStatus } from '@prisma/client';
export interface AuthenticatedUser { id: string; authUserId: string; email: string | null; fullName: string; preferredLanguage: string; role: UserRole; status: UserStatus; sessionId: string }
