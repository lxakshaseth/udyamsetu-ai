import { IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class CreateEvidenceMappingDto {
 @ApiProperty() @IsUUID() documentId!:string;
 @ApiProperty() @IsString() @Length(1,100) requirementCode!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?:string;
 @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) pageNumber?:number;
 @ApiProperty() @IsInt() @Min(0) expectedRevision!:number;
}
