import { Controller, Get, Module, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { ApplicationException, ErrorCode, Message } from '../../common/http';
import { RuleSetStatus, UserRole } from '@prisma/client';
import { IsBooleanString, IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
class JourneyQuery {
 @IsOptional() @IsIn(['en','hi','mr']) language?: string;
 @IsOptional() @IsString() @Length(1,100) jurisdiction?: string;
 @IsOptional() @IsBooleanString() trainingOnly?: string;
 @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
 @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 10;
}
@Roles(UserRole.OWNER) @ApiTags('journeys') @ApiBearerAuth() @Controller('journeys')
export class JourneysController {
 constructor(private readonly prisma: PrismaService) {}
 @Get() @Message('Journeys retrieved successfully') @ApiOperation({summary:'List available training journeys'})
 async list(@Query() query:JourneyQuery) {
   const now=new Date();
   const where={isActive:true,isTraining:true,...(query.jurisdiction ? {jurisdiction:query.jurisdiction} : {}),ruleSet_journeyId:{some:{status:RuleSetStatus.PUBLISHED,isTraining:true,OR:[{effectiveFrom:null},{effectiveFrom:{lte:now}}],AND:[{OR:[{effectiveUntil:null},{effectiveUntil:{gt:now}}]}]}}};
   return this.prisma.journey.findMany({where,select:{id:true,code:true,name:true,description:true,version:true,isTraining:true,isActive:true,jurisdiction:true},orderBy:[{code:'asc'},{id:'asc'}],skip:(query.page-1)*query.limit,take:query.limit});
 }
 @Get(':id') @Message('Journey retrieved successfully') @ApiOperation({summary:'Retrieve an available training journey'})
 async get(@Param('id',ParseUUIDPipe) id:string) {
   const now=new Date(); const journey=await this.prisma.journey.findFirst({where:{id,isActive:true,isTraining:true},select:{id:true,code:true,name:true,description:true,jurisdiction:true,version:true,isTraining:true,isActive:true,ruleSet_journeyId:{where:{status:RuleSetStatus.PUBLISHED,isTraining:true,OR:[{effectiveFrom:null},{effectiveFrom:{lte:now}}],AND:[{OR:[{effectiveUntil:null},{effectiveUntil:{gt:now}}]}]},select:{version:true},orderBy:[{publishedAt:'desc'},{id:'asc'}],take:1}}});
   if (!journey || !journey.ruleSet_journeyId.length) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Journey not found');
   const {ruleSet_journeyId,...rest}=journey; return {...rest,supportedLanguages:['en','hi','mr'],rulesetVersion:ruleSet_journeyId[0].version};
 }
}
@Module({controllers:[JourneysController]}) export class JourneysModule {}
