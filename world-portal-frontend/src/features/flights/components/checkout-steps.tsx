import { Check } from "lucide-react";

import { flights as copy } from "@/content/flights";
import { cn } from "@/lib/utils";

export type StepState = "done" | "current" | "todo";

/** The numbered circle: a tick once the step is done. */
function StepDot({
  n,
  state,
  large = false,
}: {
  n: number;
  state: StepState;
  large?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold tabular-nums",
        large ? "size-7 text-[13px]" : "size-5 text-[11px]",
        state === "done" && "bg-success text-success-foreground",
        state === "current" && "bg-primary text-primary-foreground",
        state === "todo" && "bg-muted text-muted-foreground",
      )}
    >
      {state === "done" ? <Check className={large ? "size-4" : "size-3"} /> : n}
    </span>
  );
}

/**
 * Where you are in checkout: Your flight → Travellers → Contact → Pay. The
 * first step not yet done is the current one.
 */
export function CheckoutSteps({
  steps,
}: {
  steps: { name: string; state: StepState }[];
}) {
  return (
    <ol aria-label={copy.checkout.steps.label} className="grid grid-cols-4 gap-2">
      {steps.map((step, i) => (
        <li
          key={step.name}
          aria-current={step.state === "current" ? "step" : undefined}
          className="grid gap-2"
        >
          <span
            aria-hidden
            className={cn(
              "h-1 rounded-full",
              step.state === "done"
                ? "bg-success"
                : step.state === "current"
                  ? "bg-primary"
                  : "bg-border",
            )}
          />
          {/* Names wrap rather than cut off on a narrow phone. */}
          <span className="flex min-w-0 items-start gap-1.5">
            <StepDot n={i + 1} state={step.state} />
            <span
              className={cn(
                "min-w-0 pt-px text-[12px] leading-[1.25] font-medium",
                step.state === "todo" ? "text-muted-foreground" : "text-foreground",
              )}
            >
              {step.name}
            </span>
            <span className="sr-only">
              {" "}
              (
              {step.state === "done"
                ? copy.checkout.steps.done
                : copy.checkout.steps.todo}
              )
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** A section's heading inside checkout: its number, its name, a line of help. */
export function StepHeading({
  n,
  title,
  body,
  state,
  id,
}: {
  n: number;
  title: string;
  body?: string;
  state: StepState;
  id?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <StepDot n={n} state={state} large />
      <div className="min-w-0">
        <h2 id={id} className="text-base leading-7 font-semibold">
          <span className="sr-only">{copy.checkout.steps.number(n)}</span>
          {title}
          {state === "done" ? (
            <span className="sr-only"> ({copy.checkout.steps.done})</span>
          ) : null}
        </h2>
        {body ? <p className="text-[12.5px] text-muted-foreground">{body}</p> : null}
      </div>
    </div>
  );
}
