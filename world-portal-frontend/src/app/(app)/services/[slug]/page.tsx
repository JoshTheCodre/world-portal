import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ArrowRight, Check, Sparkles } from "lucide-react";

import { ParallaxImage } from "@/components/motion/parallax-image";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { flightsEnabled } from "@/config/env";
import { findServicePage, servicePages } from "@/content/services";
import { buildMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return servicePages.map((s) => ({ slug: s.slug }));
}

/** Only the three services above exist; anything else is a 404, not a render. */
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/services/[slug]">) {
  const { slug } = await params;
  const service = findServicePage(slug);
  if (!service) return buildMetadata({ title: "Not found", noIndex: true });

  return buildMetadata({
    title: `${service.eyebrow} — coming soon`,
    description: service.intro,
    path: `/services/${service.slug}`,
  });
}

export default async function ServicePage({ params }: PageProps<"/services/[slug]">) {
  const { slug } = await params;
  const service = findServicePage(slug);
  if (!service) notFound();
  // This page describes flights as not open yet. Once they are, old links and
  // bookmarks go to the real search instead.
  if (service.slug === "flights" && flightsEnabled) redirect("/flights");

  return (
    <>
      <Section spacing="page">
        <Container>
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-14">
            <PageHeader
              crumb={service.eyebrow}
              lead={service.title}
              accent={service.titleAccent}
              body={service.intro}
              note="Not open yet. Passports and visas are live today."
              noteIcon={Sparkles}
            />

            <ParallaxImage
              src={service.image.src}
              alt={service.image.alt}
              fill
              sizes="(max-width: 1024px) 92vw, 520px"
              strength={12}
              className="aspect-[16/10] rounded-[1.75rem] lg:aspect-[16/9]"
            />
          </div>
        </Container>
      </Section>

      <Section spacing="sm" tone="muted">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14">
            <div>
              <h2 className="text-[22px] font-semibold tracking-tight text-ink-900">
                How it will work
              </h2>
              <ol className="mt-6 grid gap-5">
                {service.steps.map((step, i) => (
                  <li key={step.title} className="flex gap-4">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold tracking-tight text-ink-900">
                        {step.title}
                      </p>
                      <p className="mt-1 max-w-md text-[13.5px] leading-relaxed text-muted-foreground">
                        {step.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="grid gap-5">
              <Card variant="solid" radius="2xl" padding="lg" className="gap-0">
                <h2 className="text-[17px] font-semibold tracking-tight text-ink-900">
                  What is included
                </h2>
                <ul className="mt-4 grid gap-3">
                  {service.includes.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                      <span className="text-[13.5px] leading-relaxed text-ink-800">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card variant="solid" radius="2xl" padding="lg" className="gap-0">
                <h2 className="text-[17px] font-semibold tracking-tight text-ink-900">
                  {service.meanwhile.title}
                </h2>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-muted-foreground">
                  {service.meanwhile.body}
                </p>
                <Button asChild variant="primary" size="md" className="mt-5 self-start">
                  <Link href={service.meanwhile.href}>
                    {service.meanwhile.cta}
                    <ArrowRight />
                  </Link>
                </Button>
              </Card>
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}
