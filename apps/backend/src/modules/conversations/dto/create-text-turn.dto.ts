import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsString, Length, Min, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
export class CreateTextTurnDto {
 @ApiProperty({enum:['TEXT']}) @IsIn(['TEXT']) type!: 'TEXT';
 @ApiProperty() @Transform(({value}:{value:unknown}) => typeof value === 'string' ? value.trim() : value) @IsString() @Matches(/\S/u) text!: string;
 @ApiProperty({example:'hi'}) @IsString() @Length(2,16) language!: string;
 @ApiProperty({minimum:0}) @IsInt() @Min(0) expectedRevision!: number;
}
