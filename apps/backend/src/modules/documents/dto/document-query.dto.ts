import { Type } from 'class-transformer';
import { DocumentStatus } from '@prisma/client';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
export class DocumentQueryDto {
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) page=1;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit=10;
 @IsOptional() @IsString() @Length(1,100) documentType?:string;
 @IsOptional() @IsEnum(DocumentStatus) status?:DocumentStatus;
 @IsOptional() @IsUUID() siteId?:string;
 @IsOptional() @IsString() @Length(1,100) requirementCode?:string;
 @IsOptional() @IsString() @Length(1,100) search?:string;
 @IsOptional() @IsIn(['createdAt','originalFileName']) sortBy:'createdAt'|'originalFileName'='createdAt';
 @IsOptional() @IsIn(['asc','desc']) sortOrder:'asc'|'desc'='desc';
}
