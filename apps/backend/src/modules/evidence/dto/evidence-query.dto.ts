import { Type } from 'class-transformer';
import { EvidenceStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
export class EvidenceQueryDto {
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) page=1;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit=10;
 @IsOptional() @IsEnum(EvidenceStatus) status?:EvidenceStatus;
 @IsOptional() @IsString() @Length(1,100) requirementCode?:string;
 @IsOptional() @IsUUID() siteId?:string;
 @IsOptional() @IsUUID() documentId?:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(0) revision?:number;
}
