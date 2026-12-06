-- Flights with LetsFG, paid from the WorldStreet wallet (ADR 0018).
-- IF NOT EXISTS throughout: the live database already has these tables
-- (applied by hand with the product owner's approval before migrations
-- reached this branch), and a fresh database gets them from here.

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "FlightBookingStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'TICKETING', 'CONFIRMED', 'FAILED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "FlightSearchStatus" AS ENUM ('SEARCHING', 'COMPLETE', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "FlightSearch" (
    "id" TEXT NOT NULL,
    "clerkUserId" TEXT NOT NULL,
    "providerSearchId" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "departureDate" TEXT NOT NULL,
    "returnDate" TEXT,
    "adults" INTEGER NOT NULL,
    "children" INTEGER NOT NULL DEFAULT 0,
    "infants" INTEGER NOT NULL DEFAULT 0,
    "cabinClass" TEXT,
    "status" "FlightSearchStatus" NOT NULL DEFAULT 'SEARCHING',
    "offers" JSONB,
    "progress" TEXT,
    "lastPolledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlightSearch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "FlightPricing" (
    "id" TEXT NOT NULL,
    "usdRate" DECIMAL(14,6),
    "serviceFeePercent" DECIMAL(5,2) NOT NULL,
    "setByEmail" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlightPricing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "FlightQuote" (
    "id" TEXT NOT NULL,
    "clerkUserId" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "offerAmount" DECIMAL(12,2) NOT NULL,
    "offerCurrency" TEXT NOT NULL,
    "pricingId" TEXT NOT NULL,
    "serviceFeePercent" DECIMAL(5,2) NOT NULL,
    "serviceFee" DECIMAL(12,2) NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "chargeCurrency" TEXT NOT NULL DEFAULT 'USD',
    "nairaRate" DECIMAL(14,6),
    "nairaEstimate" DECIMAL(14,2),
    "offer" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlightQuote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "FlightBooking" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "clerkUserId" TEXT NOT NULL,
    "visaDocumentationId" TEXT,
    "status" "FlightBookingStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "quoteId" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "providerBookingId" TEXT,
    "providerState" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "bookingReference" TEXT,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "departAt" TIMESTAMP(3) NOT NULL,
    "returnAt" TIMESTAMP(3),
    "airline" TEXT NOT NULL,
    "passengerCount" INTEGER NOT NULL,
    "passengerNames" JSONB NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "offerAmount" DECIMAL(12,2) NOT NULL,
    "offerCurrency" TEXT NOT NULL,
    "chargedAmount" DECIMAL(12,2),
    "serviceFeePercent" DECIMAL(5,2) NOT NULL,
    "serviceFee" DECIMAL(12,2) NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "chargeCurrency" TEXT NOT NULL DEFAULT 'USD',
    "nairaRate" DECIMAL(14,6),
    "nairaEstimate" DECIMAL(14,2),
    "walletChargeId" TEXT,
    "refundedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "needsAttention" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FlightBooking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FlightSearch_providerSearchId_key" ON "FlightSearch"("providerSearchId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FlightSearch_clerkUserId_createdAt_idx" ON "FlightSearch"("clerkUserId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FlightPricing_createdAt_idx" ON "FlightPricing"("createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FlightQuote_clerkUserId_idx" ON "FlightQuote"("clerkUserId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FlightBooking_reference_key" ON "FlightBooking"("reference");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FlightBooking_providerBookingId_key" ON "FlightBooking"("providerBookingId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FlightBooking_walletChargeId_key" ON "FlightBooking"("walletChargeId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FlightBooking_clerkUserId_idx" ON "FlightBooking"("clerkUserId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FlightBooking_status_idx" ON "FlightBooking"("status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FlightBooking_needsAttention_idx" ON "FlightBooking"("needsAttention");

