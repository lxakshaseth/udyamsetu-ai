import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDefined, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min, ValidateNested } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class CreateFactProposalDto {
 @ApiProperty() @IsString() @Length(1,80) field!:string;
 @ApiProperty() @IsDefined() value!:unknown;
 @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,40) unit?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,40) period?:string;
 @ApiProperty() @IsInt() @Min(0) expectedRevision!:number;
}
export class FactActionDto {
 @ApiProperty({enum:['CONFIRM','CORRECT','REJECT']}) @IsIn(['CONFIRM','CORRECT','REJECT']) action!:'CONFIRM'|'CORRECT'|'REJECT';
 @ApiPropertyOptional() @IsOptional() value?:unknown;
 @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,40) unit?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,40) period?:string;
 @ApiProperty() @IsUUID() candidateId!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,200) reason?:string;
}
export class FactBatchDto {
 @ApiProperty() @IsInt() @Min(0) expectedRevision!:number;
 @ApiProperty({type:[FactActionDto]}) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(25) @ValidateNested({each:true}) @Type(()=>FactActionDto) actions!:FactActionDto[];
}
