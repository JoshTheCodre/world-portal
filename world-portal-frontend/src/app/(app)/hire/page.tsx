import { ShieldCheck } from "lucide-react";

import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { hire } from "@/content/hire";
import { HireBrowser } from "@/features/hire/components/hire-browser";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Hire a pro",
  description:
    "Photographers, private chefs, interpreters, security, childcare and fixers at your destination — vetted, with clear rates, added straight to your trip basket.",
  path: "/hire",
});

export default function HirePage() {
  return (
    <Section spacing="page">
      <Container>
        <PageHeader
          crumb={hire.eyebrow}
          lead={hire.headingLead}
          accent={hire.headingAccent}
          body={hire.body}
          note={hire.note}
          noteIcon={ShieldCheck}
        />

        <div className="mt-8">
          <HireBrowser />
        </div>
      </Container>
    </Section>
  );
}
