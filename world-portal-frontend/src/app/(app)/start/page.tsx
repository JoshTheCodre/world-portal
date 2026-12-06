import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { TripPlanner } from "@/features/trip/components/trip-planner";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Start my trip",
  description:
    "Answer a few questions about where you are going and what you already have. We will tell you exactly which steps apply to you, in the order they have to happen.",
  path: "/start",
});

export default function StartPage() {
  return (
    <Section spacing="page">
      <Container size="prose">
        <PageHeader
          crumb="Start my trip"
          lead="Tell us where you are going"
          accent="and we will do the rest."
          body="Passport, visa or both? Four quick questions and we lay out what applies to you, in order. Nothing to pay."
        />

        <div className="mt-8">
          <TripPlanner />
        </div>
      </Container>
    </Section>
  );
}
