import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsISO8601,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const E164 = /^\+[1-9]\d{6,14}$/;
const ISO2 = /^[A-Z]{2}$/;

/** Every traveller needs a whole passport: airlines refuse a ticket without one. */
export class PassportDto {
  @ApiProperty()
  @IsString()
  @Length(4, 20)
  number!: string;

  @ApiProperty({ example: 'NG' })
  @Matches(ISO2, { message: 'issuingCountry must be a 2-letter country code' })
  issuingCountry!: string;

  @ApiProperty({ example: '2031-05-01' })
  @IsISO8601({ strict: true })
  expiresOn!: string;

  @ApiProperty({ example: '2021-05-02', description: 'The "Date issued"' })
  @IsISO8601({ strict: true })
  issuedOn!: string;
}

export class FlightPassengerDto {
  @ApiProperty({ enum: ['m', 'f'] })
  @IsIn(['m', 'f'])
  gender!: 'm' | 'f';

  @ApiProperty()
  @IsString()
  @Length(1, 60)
  givenName!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 60)
  familyName!: string;

  @ApiProperty({ example: '1990-04-12' })
  @IsISO8601({ strict: true })
  bornOn!: string;

  @ApiProperty({ example: 'NG' })
  @Matches(ISO2, { message: 'nationality must be a 2-letter country code' })
  nationality!: string;

  @ApiProperty({ type: PassportDto })
  @ValidateNested()
  @Type(() => PassportDto)
  passport!: PassportDto;
}

export class FlightContactDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: '+2348012345678' })
  @Matches(E164, {
    message: 'phone must be in international format, e.g. +2348012345678',
  })
  phone!: string;
}

/** The lead traveller's home address; airline checkouts ask for it. */
export class FlightAddressDto {
  @ApiProperty()
  @IsString()
  @Length(3, 120)
  line1!: string;

  @ApiProperty()
  @IsString()
  @Length(2, 60)
  city!: string;

  @ApiProperty({ example: '100001' })
  @IsString()
  @Length(2, 12)
  postalCode!: string;

  @ApiProperty({ example: 'NG' })
  @Matches(ISO2, { message: 'country must be a 2-letter country code' })
  country!: string;
}

export class CreateFlightBookingDto {
  @ApiProperty({ description: 'The quote returned when the offer was opened' })
  @IsUUID()
  quoteId!: string;

  @ApiProperty({ type: FlightContactDto })
  @ValidateNested()
  @Type(() => FlightContactDto)
  contact!: FlightContactDto;

  @ApiProperty({ type: FlightAddressDto })
  @ValidateNested()
  @Type(() => FlightAddressDto)
  address!: FlightAddressDto;

  @ApiProperty({
    type: [FlightPassengerDto],
    description: 'Lead traveller first; one entry per traveller on the search',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(18)
  @ValidateNested({ each: true })
  @Type(() => FlightPassengerDto)
  passengers!: FlightPassengerDto[];
}
