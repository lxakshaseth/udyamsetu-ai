import { Transform } from 'class-transformer';
import { IsIn, IsString, IsUUID, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
export class CreateCaseDto {
  @ApiProperty() @IsUUID() journeyId!: string;
  @ApiProperty() @Transform(({value}: {value: unknown}) => typeof value === 'string' ? value.trim() : value) @IsString() @Length(1, 160) title!: string;
  @ApiProperty({enum:['en','hi','mr']}) @IsIn(['en','hi','mr']) language!: string;
}
