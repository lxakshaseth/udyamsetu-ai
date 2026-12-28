import { Controller, Get, Module, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Message } from '../../common/http';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DecisionAvailabilityService } from '../evaluations/services/decision-availability.service';

@ApiTags('reports') @ApiBearerAuth() @Controller('cases/:caseId/pack')
export class DecisionPackController {
 constructor(private readonly availability:DecisionAvailabilityService) {}
 @Get() @Message('Decision pack availability retrieved')
 @ApiOperation({summary:'Get decision pack availability; verified evaluations are not yet implemented'})
 async get(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string) {
  const state=await this.availability.get(user,caseId);
  return {...state,applicationDraftAllowed:false,availableExports:[],decisionPack:null};
 }
}
@Module({controllers:[DecisionPackController],providers:[DecisionAvailabilityService]})
export class ReportsModule {}
