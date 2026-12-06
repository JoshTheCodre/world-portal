import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const sectionVariants = cva("relative w-full", {
  variants: {
    spacing: {
      none: "",
      sm: "py-14 sm:py-16",
      md: "py-16 sm:py-20 lg:py-24",
      lg: "py-20 sm:py-28 lg:py-32",
      /** An inner page under the sticky header: a short top, so the title and
       * the content start high, and the usual room at the bottom. */
      page: "pt-8 pb-16 sm:pt-10 sm:pb-20 lg:pb-24",
    },
    tone: {
      default: "bg-background",
      /** The soft surface behind Testimonials, WorldSpace, and FAQ. */
      muted: "bg-muted/60 dark:bg-muted/30",
      ink: "bg-ink-950 text-white",
      none: "",
    },
  },
  defaultVariants: { spacing: "md", tone: "default" },
});

export type SectionProps = React.ComponentProps<"section"> &
  VariantProps<typeof sectionVariants>;

export function Section({ className, spacing, tone, ...props }: SectionProps) {
  return (
    <section
      data-slot="section"
      className={cn(sectionVariants({ spacing, tone }), className)}
      {...props}
    />
  );
}

export { sectionVariants };
