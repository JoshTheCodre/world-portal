import { Suspense } from "react";
import { notFound } from "next/navigation";

import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { SectionHeading } from "@/components/ui/section-heading";
import { flightsEnabled } from "@/config/env";
import { flights } from "@/content/flights";
import { FlightSearch } from "@/features/flights/components/flight-search";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: flights.meta.title,
  description: flights.meta.description,
  path: "/flights",
});

export default function FlightsPage() {
  if (!flightsEnabled) notFound();
  return (
    <Section spacing="md">
      <Container className="grid gap-8">
        <SectionHeading
          as="h1"
          eyebrow={flights.hero.eyebrow}
          lead={flights.hero.lead}
          accent={flights.hero.accent}
          body={flights.hero.body}
          size="md"
          className="max-w-2xl"
        />
        <Suspense>
          <FlightSearch />
        </Suspense>
      </Container>
    </Section>
  );
}
