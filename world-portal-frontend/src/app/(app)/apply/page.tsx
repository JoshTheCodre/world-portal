import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { ApplicationForm } from "@/features/visa/components/application-form";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Start a visa application",
  description:
    "Submit your visa application to E-Embassy — upload your documents, submit in one sitting, and track the decision with your reference.",
  path: "/apply",
});

export default function ApplyPage() {
  return (
    <Section spacing="page">
      <Container>
        <PageHeader
          crumb="Visa application"
          lead="Start your application"
          accent="in one sitting."
          body="Four short steps and your documents, about ten minutes. Nothing to pay now: a consultant reviews your file first and sends a fixed quote."
        />

        <div className="mt-8">
          <ApplicationForm />
        </div>
      </Container>
    </Section>
  );
}
