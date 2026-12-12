"use client";

import { useState } from "react";
import type { CalloutRespondPayload } from "@/lib/callout-respond";
import {
  CALLOUT_RESPONSE_LABELS,
  CALLOUT_URGENCY_LABELS,
  type MemberResponseChoice,
} from "@/lib/callouts-types";
import { formatClockTime, formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldLabel } from "@/components/ui/Field";
import { Input, Textarea } from "@/components/ui/Input";

const ETA_PRESETS = [15, 30, 45, 60, 90];

export function CalloutRespondForm({
  token,
  initial,
}: {
  token: string;
  initial: CalloutRespondPayload;
}) {
  const [payload, setPayload] = useState(initial);
  const [eta, setEta] = useState(initial.etaMinutes?.toString() ?? "");
  const [note, setNote] = useState(initial.responseNote);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const closed = payload.callout.status !== "open" || payload.expired;

  async function submit(status: MemberResponseChoice) {
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/callouts/respond/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, etaMinutes: status === "responding" ? eta || null : null, note }),
      });
      const json = (await res.json()) as CalloutRespondPayload & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to save response");
      setPayload(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save response");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div
        className={cn(
          "rounded-lg border p-4",
          payload.callout.urgency === "emergency" && "border-destructive bg-destructive/5"
        )}
      >
        {payload.callout.agencyName ? (
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {payload.callout.agencyName}
          </p>
        ) : null}
        <h1 className="text-xl font-bold">{payload.callout.title}</h1>
        <p className="text-xs text-muted-foreground">
          {CALLOUT_URGENCY_LABELS[payload.callout.urgency]} · {formatDateTime(payload.callout.createdAt)}
        </p>
        {payload.callout.message ? (
          <p className="mt-3 whitespace-pre-wrap text-sm">{payload.callout.message}</p>
        ) : null}
      </div>

      <p className="text-sm">
        Hi {payload.memberName}. Current response:{" "}
        <span className="font-semibold">{CALLOUT_RESPONSE_LABELS[payload.responseStatus]}</span>
        {payload.etaMinutes != null && payload.respondedAt
          ? ` · ETA ${payload.etaMinutes} min (arrive ~${formatClockTime(
              new Date(new Date(payload.respondedAt).getTime() + payload.etaMinutes * 60_000)
            )})`
          : ""}
      </p>

      {closed ? (
        <p className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
          {payload.expired ? "This link has expired." : "This callout is closed."} No further responses
          are needed.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="respond-eta">ETA (minutes)</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {ETA_PRESETS.map((minutes) => (
                <Button
                  key={minutes}
                  type="button"
                  size="sm"
                  variant={eta === String(minutes) ? "default" : "outline"}
                  disabled={saving}
                  onClick={() => setEta(String(minutes))}
                >
                  {minutes}
                </Button>
              ))}
            </div>
            <Input
              id="respond-eta"
              type="number"
              inputMode="numeric"
              min={0}
              value={eta}
              disabled={saving}
              onChange={(e) => setEta(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="respond-note">Note (optional)</FieldLabel>
            <Textarea
              id="respond-note"
              rows={2}
              value={note}
              disabled={saving}
              placeholder="Bringing UTV, can stay overnight, etc."
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Button size="lg" disabled={saving} onClick={() => void submit("responding")}>
              Responding{eta ? ` — ETA ${eta} min` : ""}
            </Button>
            <Button size="lg" variant="outline" disabled={saving} onClick={() => void submit("acknowledged")}>
              Acknowledged (standing by)
            </Button>
            <Button size="lg" variant="outline" disabled={saving} onClick={() => void submit("unavailable")}>
              Unavailable
            </Button>
          </div>
          {error ? <FieldError>{error}</FieldError> : null}
        </div>
      )}
    </div>
  );
}
