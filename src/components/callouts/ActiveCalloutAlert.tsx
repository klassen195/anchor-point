"use client";

import { useState } from "react";
import Link from "next/link";
import { Megaphone, ChevronDown, ChevronUp } from "lucide-react";
import {
  CALLOUT_RESPONSE_LABELS,
  CALLOUT_URGENCY_LABELS,
} from "@/lib/callouts-types";
import type { MyActiveCallout } from "@/lib/my-active-callouts";
import { formatClockTime, formatDateTime } from "@/lib/dates";
import { CalloutRespondControls } from "@/components/callouts/CalloutRespondControls";

const URGENCY_SHELL: Record<MyActiveCallout["urgency"], string> = {
  emergency: "bg-red-700 text-white",
  priority: "bg-amber-600 text-white",
  routine: "bg-slate-800 text-white",
};

function arrivalLabel(callout: MyActiveCallout) {
  if (callout.etaMinutes == null || !callout.respondedAt) return null;
  const arrival = new Date(
    new Date(callout.respondedAt).getTime() + callout.etaMinutes * 60_000
  );
  return `ETA ${callout.etaMinutes} min (~${formatClockTime(arrival)})`;
}

function primaryCallout(callouts: MyActiveCallout[]) {
  return callouts[0] ?? null;
}

function morePendingCount(callouts: MyActiveCallout[], primaryId: string) {
  return callouts.filter((c) => c.calloutId !== primaryId && c.responseStatus === "pending")
    .length;
}

/** Sticky header strip — urgency, title, desktop respond controls. */
export function ActiveCalloutAlert({ callouts }: { callouts: MyActiveCallout[] }) {
  const callout = primaryCallout(callouts);
  const [expanded, setExpanded] = useState(false);
  if (!callout) return null;

  const needsResponse = callout.responseStatus === "pending";
  const showControls = needsResponse || expanded;
  const morePending = morePendingCount(callouts, callout.calloutId);

  return (
    <div
      className={`border-b ${URGENCY_SHELL[callout.urgency]}`}
      role="status"
      aria-live={needsResponse ? "assertive" : "polite"}
    >
      <div className="container mx-auto px-4 py-3 sm:py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/90">
              <Megaphone className="h-4 w-4 shrink-0" aria-hidden />
              {CALLOUT_URGENCY_LABELS[callout.urgency]} callout
              {needsResponse ? (
                <span className="rounded bg-white px-1.5 py-0.5 font-bold normal-case tracking-normal text-red-800">
                  Response needed
                </span>
              ) : (
                <span className="rounded bg-white/20 px-1.5 py-0.5 normal-case tracking-normal">
                  {CALLOUT_RESPONSE_LABELS[callout.responseStatus]}
                  {arrivalLabel(callout) ? ` · ${arrivalLabel(callout)}` : ""}
                </span>
              )}
            </p>
            <p className="text-lg font-bold leading-tight sm:text-xl">{callout.title}</p>
            <p className="text-xs text-white/75">{formatDateTime(callout.createdAt)}</p>
            {callout.message && showControls ? (
              <p className="hidden max-w-3xl whitespace-pre-wrap text-sm text-white/95 md:block md:text-base">
                {callout.message}
              </p>
            ) : null}
            {callout.message && needsResponse ? (
              <p className="line-clamp-2 max-w-3xl text-sm text-white/95 md:hidden">
                {callout.message}
              </p>
            ) : null}
            {morePending > 0 ? (
              <p className="text-sm text-white/85">
                +{morePending} more open callout{morePending === 1 ? "" : "s"} needing a response.{" "}
                <Link href="/callouts" className="font-semibold underline underline-offset-2">
                  View all
                </Link>
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={`/callouts/${callout.calloutId}`}
              className="rounded-md border border-white/40 px-3 py-2 text-sm font-medium text-white hover:bg-white/15"
            >
              Details
            </Link>
            {!needsResponse ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md border border-white/40 px-3 py-2 text-sm font-medium text-white hover:bg-white/15"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                Change response
                {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            ) : null}
          </div>
        </div>

        {/* Desktop always; mobile only when changing an existing response (pending uses bottom dock). */}
        {showControls ? (
          <CalloutRespondControls
            className={needsResponse ? "mt-4 hidden md:block" : "mt-4"}
            calloutId={callout.calloutId}
            responseStatus={callout.responseStatus}
            etaMinutes={callout.etaMinutes}
            tone="onDark"
            size="banner"
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * Mobile thumb-zone respond dock + in-flow spacer.
 * Mount as a sibling after the sticky header (not inside it).
 */
export function ActiveCalloutMobileDock({ callouts }: { callouts: MyActiveCallout[] }) {
  const callout = primaryCallout(callouts);
  if (!callout) return null;
  if (callout.responseStatus !== "pending") return null;

  return (
    <>
      <div
        className={`fixed inset-x-0 bottom-0 z-[90] border-t md:hidden ${URGENCY_SHELL[callout.urgency]} pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.25)]`}
      >
        <div className="px-4 py-3">
          <p className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-white/90">
            Tap your response
          </p>
          <CalloutRespondControls
            calloutId={callout.calloutId}
            responseStatus={callout.responseStatus}
            etaMinutes={callout.etaMinutes}
            tone="onDark"
            size="banner"
          />
        </div>
      </div>
      <div className="h-[17rem] shrink-0 md:hidden" aria-hidden />
    </>
  );
}
