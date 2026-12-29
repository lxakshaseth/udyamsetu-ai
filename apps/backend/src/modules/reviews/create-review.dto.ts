import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Min } from 'class-validator';
export const reviewCategories=['FACT_CONFLICT','EVIDENCE_CONFLICT','UNREADABLE_EVIDENCE','SITE_CLASSIFICATION','RULE_AMBIGUITY','RULE_GAP','SOURCE_CONFLICT','MANDATORY_REVIEW','OWNER_CLARIFICATION','OTHER'] as const;
export class CreateReviewDto {
 @ApiProperty({enum:reviewCategories}) @IsIn(reviewCategories) category!: typeof reviewCategories[number];
 @ApiProperty({maxLength:1000}) @Transform(({value}:{value:unknown})=>typeof value==='string'?value.trim():value) @IsString() @Length(1,1000) @Matches(/\S/u) question!:string;
 @ApiPropertyOptional({maxLength:2000}) @IsOptional() @Transform(({value}:{value:unknown})=>typeof value==='string'?value.trim():value) @IsString() @Length(1,2000) @Matches(/\S/u) description?:string;
 @ApiProperty({minimum:0}) @IsInt() @Min(0) expectedRevision!:number;
}
