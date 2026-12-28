import { Controller, Get, Module, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DecisionAvailabilityService } from './services/decision-availability.service';
@ApiTags('evaluations') @ApiBearerAuth() @Controller('cases/:caseId/decision')
export class DecisionController {
 constructor(private readonly service:DecisionAvailabilityService) {}
 @Get() @Message('Evaluation status retrieved') @ApiOperation({summary:'Get current evaluation availability; decision verification is not implemented'}) get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string) { return this.service.get(user,caseId); }
}
@Module({controllers:[DecisionController],providers:[DecisionAvailabilityService]}) export class EvaluationsModule {}
