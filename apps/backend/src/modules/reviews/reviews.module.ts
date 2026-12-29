import { Body, Controller, Get, Headers, Module, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Message } from '../../common/http';
import { CurrentUser, AuthenticatedRequest } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { PaginationDto } from '../cases/dto/pagination.dto';
import { CreateReviewDto } from './create-review.dto';
import { ReviewsService } from './reviews.service';
@ApiTags('reviews') @ApiBearerAuth() @Roles(UserRole.OWNER) @Controller('cases/:caseId/reviews')
export class ReviewsController {
 constructor(private readonly reviews:ReviewsService) {}
 @Post() @ApiHeader({name:'Idempotency-Key',required:true}) @ApiOperation({summary:'Record an owner review request; reviewer processing is unavailable'}) @Message('Review request recorded')
 create(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Body() dto:CreateReviewDto,@Headers('idempotency-key') key:string|undefined,@Req() req:AuthenticatedRequest) {return this.reviews.create(user,caseId,dto,key,String(req.id));}
 @Get() @ApiOperation({summary:'List owner review requests'}) @Message('Review requests retrieved')
 list(@CurrentUser() user:AuthenticatedUser,@Param('caseId',ParseUUIDPipe) caseId:string,@Query() query:PaginationDto) {return this.reviews.list(user,caseId,query.page,query.limit);}
}
@Module({controllers:[ReviewsController],providers:[ReviewsService]}) export class ReviewsModule {}
