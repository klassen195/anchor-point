"use client";

import { useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { Megaphone, X } from "lucide-react";
import {
  CALLOUT_RESPONSE_LABELS,
  CALLOUT_URGENCY_LABELS,
} from "@/lib/callouts-types";
import type { MyActiveCallout } from "@/lib/my-active-callouts";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { CalloutRespondControls } from "@/components/callouts/CalloutRespondControls";
import { Button } from "@/components/ui/Button";

const FRAME =
  "fixed z-[105] bg-red-600 transition-colors hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:ring-offset-2";

function primaryPending(callouts: MyActiveCallout[]) {
  return callouts.find((c) => c.responseStatus === "pending") ?? null;
}

function morePendingCount(callouts: MyActiveCallout[], primaryId: string) {
  return callouts.filter(
    (c) => c.calloutId !== primaryId && c.responseStatus === "pending"
  ).length;
}

/** Clickable red page frame (desktop) + compact mobile bar; opens respond popup. */
export function ActiveCalloutAlert({ callouts }: { callouts: MyActiveCallout[] }) {
  const [open, setOpen] = useState(false);
  const callout = primaryPending(callouts);
  if (!callout) return null;

  const morePending = morePendingCount(callouts, callout.calloutId);
  const label = `${CALLOUT_URGENCY_LABELS[callout.urgency]} callout — ${callout.title}. Click to respond.`;

  function openRespond() {
    setOpen(true);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {/* Desktop: red frame around the viewport */}
      <div className="pointer-events-none fixed inset-0 z-[105] hidden md:block">
        <button
          type="button"
          aria-label={label}
          className={cn(FRAME, "pointer-events-auto inset-x-0 top-0 h-3")}
          onClick={openRespond}
        />
        <button
          type="button"
          aria-label={label}
          className={cn(FRAME, "pointer-events-auto inset-x-0 bottom-0 h-3")}
          onClick={openRespond}
        />
        <button
          type="button"
          aria-label={label}
          className={cn(FRAME, "pointer-events-auto inset-y-0 left-0 w-3")}
          onClick={openRespond}
        />
        <button
          type="button"
          aria-label={label}
          className={cn(FRAME, "pointer-events-auto inset-y-0 right-0 w-3")}
          onClick={openRespond}
        />
        <button
          type="button"
          onClick={openRespond}
          className="pointer-events-auto absolute left-1/2 top-0 z-[106] flex -translate-x-1/2 items-center gap-2 rounded-b-md bg-red-600 px-4 py-1.5 text-sm font-bold text-white shadow-md hover:bg-red-500"
        >
          <Megaphone className="h-4 w-4" aria-hidden />
          Callout — click to respond
        </button>
      </div>

      {/* Mobile: compact top bar (frame is desktop-only) */}
      <button
        type="button"
        onClick={openRespond}
        className="flex w-full items-center justify-center gap-2 bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-500 md:hidden"
      >
        <Megaphone className="h-4 w-4 shrink-0" aria-hidden />
        <span className="truncate">
          {CALLOUT_URGENCY_LABELS[callout.urgency]}: {callout.title}
        </span>
        <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-xs font-bold text-red-700">
          Respond
        </span>
      </button>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[110] bg-black/60 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          className={cn(
            "fixed z-[120] flex max-h-[min(90vh,40rem)] w-[calc(100%-1.5rem)] max-w-lg flex-col overflow-hidden rounded-lg border bg-background shadow-xl",
            "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
            "data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out"
          )}
          aria-describedby={undefined}
        >
          <div className="border-b border-red-200 bg-red-50 px-5 py-4 pr-12">
            <Dialog.Title className="flex items-center gap-2 text-lg font-bold text-red-900">
              <Megaphone className="h-5 w-5 shrink-0" aria-hidden />
              {CALLOUT_URGENCY_LABELS[callout.urgency]} callout
            </Dialog.Title>
            <p className="mt-1 text-base font-semibold text-foreground">{callout.title}</p>
            <p className="text-xs text-muted-foreground">{formatDateTime(callout.createdAt)}</p>
            {callout.message ? (
              <p className="mt-3 max-h-28 overflow-y-auto whitespace-pre-wrap text-sm text-foreground">
                {callout.message}
              </p>
            ) : null}
            {morePending > 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                +{morePending} more needing a response.{" "}
                <Link
                  href="/callouts"
                  className="font-medium text-foreground underline underline-offset-2"
                  onClick={() => setOpen(false)}
                >
                  View all
                </Link>
              </p>
            ) : null}
          </div>

          <div className="overflow-y-auto px-5 py-4">
            <p className="mb-3 text-sm text-muted-foreground">
              Current:{" "}
              <span className="font-semibold text-foreground">
                {CALLOUT_RESPONSE_LABELS[callout.responseStatus]}
              </span>
            </p>
            <CalloutRespondControls
              calloutId={callout.calloutId}
              responseStatus={callout.responseStatus}
              etaMinutes={callout.etaMinutes}
              tone="onLight"
              size="banner"
            />
            <div className="mt-4 flex justify-end">
              <Button asChild variant="outline" size="sm">
                <Link href={`/callouts/${callout.calloutId}`} onClick={() => setOpen(false)}>
                  Open callout board
                </Link>
              </Button>
            </div>
          </div>

          <Dialog.Close className="absolute right-3 top-3 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground">
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
