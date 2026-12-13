"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { respondToCalloutAsSelf } from "@/app/callouts/member-respond-actions";
import {
  CALLOUT_RESPONSE_LABELS,
  type CalloutResponseStatus,
  type MemberResponseChoice,
} from "@/lib/callouts-types";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldLabel } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";

const ETA_PRESETS = [15, 30, 45, 60, 90];

type Tone = "onDark" | "onLight";

export function CalloutRespondControls({
  calloutId,
  responseStatus,
  etaMinutes,
  tone = "onDark",
  size = "banner",
  className,
}: {
  calloutId: string;
  responseStatus: CalloutResponseStatus;
  etaMinutes?: number | null;
  tone?: Tone;
  size?: "banner" | "card";
  className?: string;
}) {
  const router = useRouter();
  const [eta, setEta] = useState(etaMinutes != null ? String(etaMinutes) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const onDark = tone === "onDark";
  const large = size === "banner";

  function respond(status: MemberResponseChoice) {
    setError(null);
    startTransition(async () => {
      try {
        await respondToCalloutAsSelf({
          calloutId,
          status,
          etaMinutes: status === "responding" && eta ? Number(eta) : null,
        });
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to respond");
      }
    });
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="space-y-1.5">
        <FieldLabel
          htmlFor={`callout-eta-${calloutId}`}
          className={cn(onDark && "text-white/90")}
        >
          ETA if responding (minutes)
        </FieldLabel>
        <div className="flex flex-wrap gap-2">
          {ETA_PRESETS.map((minutes) => (
            <Button
              key={minutes}
              type="button"
              size={large ? "default" : "sm"}
              variant={eta === String(minutes) ? "secondary" : "outline"}
              disabled={pending}
              className={cn(
                onDark &&
                  eta !== String(minutes) &&
                  "border-white/40 bg-transparent text-white hover:bg-white/15 hover:text-white"
              )}
              onClick={() => setEta(String(minutes))}
            >
              {minutes}
            </Button>
          ))}
        </div>
        <Input
          id={`callout-eta-${calloutId}`}
          type="number"
          inputMode="numeric"
          min={0}
          value={eta}
          disabled={pending}
          placeholder="Custom"
          className={cn(
            large && "h-11 text-base",
            onDark &&
              "border-white/40 bg-white/10 text-white placeholder:text-white/50 focus-visible:ring-white/40"
          )}
          onChange={(e) => setEta(e.target.value)}
        />
      </div>

      <div className={cn("grid gap-2", large ? "sm:grid-cols-3" : "sm:grid-cols-[auto_auto_auto] sm:justify-start")}>
        <Button
          size={large ? "lg" : "sm"}
          disabled={pending}
          className={cn(
            large && "h-12 text-base font-semibold",
            onDark && "bg-white text-red-800 hover:bg-white/90"
          )}
          onClick={() => respond("responding")}
        >
          Responding{eta ? ` · ${eta} min` : ""}
        </Button>
        <Button
          size={large ? "lg" : "sm"}
          variant="outline"
          disabled={pending}
          className={cn(
            large && "h-12 text-base font-semibold",
            onDark && "border-white/50 bg-transparent text-white hover:bg-white/15 hover:text-white"
          )}
          onClick={() => respond("acknowledged")}
        >
          Acknowledged
        </Button>
        <Button
          size={large ? "lg" : "sm"}
          variant="outline"
          disabled={pending}
          className={cn(
            large && "h-12 text-base font-semibold",
            onDark && "border-white/50 bg-transparent text-white hover:bg-white/15 hover:text-white"
          )}
          onClick={() => respond("unavailable")}
        >
          Unavailable
        </Button>
      </div>

      {responseStatus !== "pending" ? (
        <p className={cn("text-sm font-medium", onDark ? "text-white/85" : "text-muted-foreground")}>
          Current: {CALLOUT_RESPONSE_LABELS[responseStatus]}
          {etaMinutes != null ? ` · ETA ${etaMinutes} min` : ""}
        </p>
      ) : null}

      {error ? (
        <FieldError className={cn(onDark && "text-amber-100")}>{error}</FieldError>
      ) : null}
    </div>
  );
}
