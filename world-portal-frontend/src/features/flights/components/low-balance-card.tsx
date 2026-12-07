import { ArrowUpRight, RefreshCw, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { WORLDSTREET_TOPUP_URL } from "@/config/auth";
import { flights as copy } from "@/content/flights";

/**
 * A short wallet is a normal moment, not an error (HTTP 402 from booking):
 * nothing was taken, the details are kept, and the way on is to top up in
 * WorldStreet and pay again. Calm tones only; no red.
 */
export function LowBalanceCard({
  amount,
  onRetry,
  retryLabel = copy.checkout.lowBalance.retry,
  retrying = false,
}: {
  /** What this flight costs, already formatted ("$98.70"). */
  amount: string;
  onRetry: () => void;
  retryLabel?: string;
  retrying?: boolean;
}) {
  const text = copy.checkout.lowBalance;
  return (
    <section
      role="status"
      aria-labelledby="low-balance-title"
      className="grid gap-4 rounded-2xl border border-primary/25 bg-primary/5 p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <Wallet className="size-5" aria-hidden />
        </span>
        <div className="grid gap-1">
          <h3 id="low-balance-title" className="text-[15px] font-semibold">
            {text.title}
          </h3>
          <p className="text-[20px] font-bold tabular-nums">{text.need(amount)}</p>
          <p className="text-[12.5px] text-muted-foreground">{text.body}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <a href={WORLDSTREET_TOPUP_URL} target="_blank" rel="noopener noreferrer">
            {text.topUp}
            <ArrowUpRight className="size-4" aria-hidden />
            <span className="sr-only"> {text.newTab}</span>
          </a>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRetry}
          isLoading={retrying}
        >
          <RefreshCw className="size-4" aria-hidden />
          {retryLabel}
        </Button>
      </div>
    </section>
  );
}
