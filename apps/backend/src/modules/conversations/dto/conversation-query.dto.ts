import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { TurnStatus, TurnType } from '@prisma/client';
export class ConversationQueryDto {
 @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit=20;
 @IsOptional() @IsUUID() cursor?:string;
 @IsOptional() @IsEnum(TurnType) type?:TurnType;
 @IsOptional() @IsEnum(TurnStatus) status?:TurnStatus;
}
