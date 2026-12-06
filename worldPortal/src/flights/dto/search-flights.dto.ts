import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export const CABIN_CLASSES = [
  'economy',
  'premium_economy',
  'business',
  'first',
] as const;
export type CabinClass = (typeof CABIN_CLASSES)[number];

const IATA = /^[A-Z]{3}$/;

export class SearchFlightsDto {
  @ApiProperty({
    example: 'LOS',
    description: 'Origin airport or city IATA code',
  })
  @Matches(IATA, { message: 'origin must be a 3-letter airport or city code' })
  origin!: string;

  @ApiProperty({
    example: 'LHR',
    description: 'Destination airport or city IATA code',
  })
  @Matches(IATA, {
    message: 'destination must be a 3-letter airport or city code',
  })
  destination!: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsISO8601({ strict: true })
  departureDate!: string;

  @ApiPropertyOptional({
    example: '2027-01-05',
    description: 'Leave out for one-way',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  returnDate?: string;

  @ApiProperty({ minimum: 1, maximum: 9, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  adults: number = 1;

  @ApiPropertyOptional({
    type: [Number],
    description: 'Age of each child, 2–11',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(2, { each: true })
  @Max(11, { each: true })
  childAges?: number[];

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 9,
    default: 0,
    description: 'Under 2, on a lap',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9)
  infants?: number;

  @ApiPropertyOptional({ enum: CABIN_CLASSES, default: 'economy' })
  @IsOptional()
  @IsIn(CABIN_CLASSES)
  cabinClass?: CabinClass;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 2,
    description: 'Most stops per direction',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2)
  maxConnections?: number;
}
