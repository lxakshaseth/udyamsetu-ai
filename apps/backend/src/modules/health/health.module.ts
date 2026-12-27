import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TerminusModule } from '@nestjs/terminus';
import { DatabaseHealthIndicator } from '../../infrastructure/database/database-health.indicator';
import { Public } from '../auth/decorators/public.decorator';
import { Message } from '../../common/http';
import type { Environment } from '../../config/env';
@Public() @ApiTags('health') @Controller('health') export class HealthController { constructor(private readonly config: ConfigService<Environment,true>, private readonly database: DatabaseHealthIndicator) {} @Get() @Message('Service is running') @ApiOperation({summary:'Service status'}) @ApiOkResponse({description:'Service is running'}) status() { return {service:this.config.get('APP_NAME',{infer:true}),status:'healthy',version:this.config.get('APP_VERSION',{infer:true}),uptime:Math.floor(process.uptime())}; } @Get('live') @ApiOperation({summary:'Process liveness'}) live() { return {status:'healthy'}; } @Get('ready') @Message('Service is ready') @ApiOperation({summary:'Readiness of active dependencies'}) async ready() { if (!(await this.database.isAvailable())) throw new ServiceUnavailableException(); return {status:'healthy',dependencies:{database:{status:'up'}}}; } }
@Module({imports:[TerminusModule],controllers:[HealthController]}) export class HealthModule {}
