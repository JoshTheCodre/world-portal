import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDefined,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** A blank field is missing, never 0. */
const toNumber = ({ value }: { value: unknown }) =>
  value === '' || value === null || value === undefined
    ? undefined
    : Number(value);

/**
 * Our fee for flights, and the naira display rate (ADR 0018 §4.4).
 * Managers only.
 */
export class SetFlightPricingDto {
  @ApiProperty({ example: 5, description: 'Our fee, % of the USD fare' })
  @Transform(toNumber)
  @IsDefined({ message: 'serviceFeePercent is required' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(50)
  serviceFeePercent!: number;

  @ApiPropertyOptional({
    example: 1550,
    description:
      'Naira per one US dollar, used only to show "about ₦…" next to prices',
  })
  @Transform(toNumber)
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(100.000001, { message: 'usdRate must be more than 100' })
  @Max(99999.999999, { message: 'usdRate must be less than 100,000' })
  usdRate?: number;

  @ApiPropertyOptional({ example: 'Launch fee' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
