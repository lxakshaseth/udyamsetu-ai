import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
import { AuthGuard } from './guards/auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { SupabaseClientFactory } from '../../infrastructure/supabase/supabase-client.factory';
import { RolesGuard } from './guards/roles.guard';
import { TokenVerificationService } from './token-verification.service';
import { CaseAccessPolicy } from './case-access.policy';
@ApiTags('auth') @ApiBearerAuth() @Controller('auth')
export class AuthController { @Get('me') @ApiOperation({summary:'Get the current authenticated profile'}) me(@CurrentUser() user: AuthenticatedUser) { return {id:user.id,fullName:user.fullName,preferredLanguage:user.preferredLanguage,email:user.email,role:user.role,status:user.status}; } }
@Module({controllers:[AuthController],providers:[TokenVerificationService,CaseAccessPolicy,SupabaseClientFactory,{provide:APP_GUARD,useClass:AuthGuard},{provide:APP_GUARD,useClass:RolesGuard},{provide:APP_GUARD,useClass:CsrfGuard}],exports:[CaseAccessPolicy]}) export class AuthModule {}
