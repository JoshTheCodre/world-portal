import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class QuoteOfferDto {
  @ApiProperty({ description: 'The search the offer came from' })
  @IsUUID()
  searchId!: string;
}
