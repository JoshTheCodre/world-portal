"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { flights as copy } from "@/content/flights";
import { composePhone, dialCodes, splitPhone } from "@/features/flights/results";

/**
 * A phone number as people type it: the country code in its own box
 * (Nigeria first), the number as written, spaces, dashes and the leading 0
 * welcome. The form only ever holds the joined international number.
 */
export function PhoneField({
  id,
  value,
  onChange,
  onBlur,
  error,
}: {
  id: string;
  value: string;
  onChange: (phone: string) => void;
  onBlur?: () => void;
  error?: string;
}) {
  const [parts, setParts] = React.useState(() => {
    const { code, local } = splitPhone(value);
    const country = dialCodes.find((d) => d.code === code)?.country ?? "NG";
    return { country: country as string, local };
  });
  const codeOf = (country: string) =>
    dialCodes.find((d) => d.country === country)?.code ?? "+234";

  const update = (next: { country: string; local: string }) => {
    setParts(next);
    onChange(composePhone(codeOf(next.country), next.local));
  };

  const errorId = `${id}-error`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{copy.checkout.phoneNumber}</Label>
      <div className="flex gap-2">
        <Select
          value={parts.country}
          onValueChange={(country) => update({ ...parts, country })}
        >
          <SelectTrigger
            className="w-[100px] shrink-0 tabular-nums"
            aria-label={copy.checkout.phoneCode}
          >
            {/* Just the code here; the list names each country. */}
            <SelectValue>{codeOf(parts.country)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {dialCodes.map((d) => (
              <SelectItem key={d.country} value={d.country}>
                {d.name} {d.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="0801 234 5678"
          value={parts.local}
          onChange={(e) => update({ ...parts, local: e.target.value })}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : `${id}-hint`}
          className="min-w-0 flex-1"
        />
      </div>
      {error ? (
        <p id={errorId} className="text-[11.5px] text-destructive-text">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-[11.5px] text-muted-foreground">
          {copy.checkout.phoneHint}
        </p>
      )}
    </div>
  );
}
