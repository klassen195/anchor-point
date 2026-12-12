"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  closeCallout,
  promoteToIncident,
  reopenCallout,
  respondToCalloutAsSelf,
  sendCallout,
} from "@/app/callouts/actions";
import {
  CALLOUT_RESPONSE_LABELS,
  CALLOUT_RESPONSE_STATUSES,
  CALLOUT_STATUS_LABELS,
  CALLOUT_URGENCY_LABELS,
  countCalloutResponses,
  type Callout,
  type CalloutRecipient,
  type CalloutResponseStatus,
  type MemberResponseChoice,
  type MessageDelivery,
} from "@/lib/callouts-types";
import { MISSION_KIND_LABELS, MISSION_KINDS } from "@/lib/incident-catalog";
import { personnelDisplayName } from "@/lib/personnel-types";
import { formatClockTime, formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldError, FieldLabel } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";

const REFRESH_MS = 15_000;

const STATUS_TONE: Record<CalloutResponseStatus, string> = {
  responding: "border-green-600/40 bg-green-50",
  acknowledged: "border-sky-600/40 bg-sky-50",
  unavailable: "border-zinc-400/40 bg-zinc-50",
  pending: "border-amber-500/40 bg-amber-50",
  no_response: "border-zinc-300 bg-background",
};

const BOARD_ORDER: CalloutResponseStatus[] = [
  "responding",
  "acknowledged",
  "pending",
  "unavailable",
  "no_response",
];

function recipientName(row: CalloutRecipient) {
  return personnelDisplayName({
    display_name: row.profile?.display_name ?? null,
    first_name: row.profile?.first_name,
    last_name: row.profile?.last_name,
    email: row.profile?.email ?? null,
  });
}

function etaLabel(row: CalloutRecipient) {
  if (row.eta_minutes == null || !row.responded_at) return null;
  const arrival = new Date(new Date(row.responded_at).getTime() + row.eta_minutes * 60_000);
  return `ETA ${row.eta_minutes} min (${formatClockTime(arrival)})`;
}

function SelfResponse({ calloutId, mine }: { calloutId: string; mine: CalloutRecipient }) {
  const router = useRouter();
  const [eta, setEta] = useState(mine.eta_minutes?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          Your response: {CALLOUT_RESPONSE_LABELS[mine.response_status]}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-2">
        <div className="w-28 space-y-1">
          <FieldLabel htmlFor="self-eta">ETA (min)</FieldLabel>
          <Input
            id="self-eta"
            type="number"
            min={0}
            value={eta}
            disabled={pending}
            onChange={(e) => setEta(e.target.value)}
          />
        </div>
        <Button size="sm" disabled={pending} onClick={() => respond("responding")}>
          Responding
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => respond("acknowledged")}>
          Acknowledge
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => respond("unavailable")}>
          Unavailable
        </Button>
        {error ? <FieldError className="w-full">{error}</FieldError> : null}
      </CardContent>
    </Card>
  );
}

function ManageActions({
  callout,
  activeIncidents,
}: {
  callout: Callout;
  activeIncidents: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [incidentId, setIncidentId] = useState(callout.incident_id ?? "");
  const [missionKind, setMissionKind] = useState("other");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const isOpen = callout.status === "open";
  const isDraft = callout.status === "draft";

  function run(action: () => Promise<string | void>) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        const message = await action();
        if (message) setNotice(message);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed");
      }
    });
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Manage</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {isDraft || isOpen ? (
            <Button
              size="sm"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  if (!window.confirm(isDraft ? "Send this callout now?" : "Page any newly eligible members?")) return;
                  const summary = await sendCallout(callout.id);
                  return `Paged ${summary.recipients}: SMS ${summary.sms.sent} sent / ${summary.sms.skipped} skipped / ${summary.sms.failed} failed; email ${summary.email.sent} sent / ${summary.email.skipped} skipped / ${summary.email.failed} failed.`;
                })
              }
            >
              {isDraft ? "Send callout" : "Page new eligible members"}
            </Button>
          ) : null}
          {isOpen || isDraft ? (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => run(() => closeCallout(callout.id))}
              >
                Close
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm("Cancel this callout?")) return;
                  run(() => closeCallout(callout.id, { cancel: true }));
                }}
              >
                Cancel callout
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => reopenCallout(callout.id))}>
              Reopen
            </Button>
          )}
        </div>

        <form
          className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const result = await promoteToIncident({
                calloutId: callout.id,
                incidentId: incidentId || null,
                missionKind,
              });
              router.push(`/incidents/${result.incidentId}`);
              return `Added ${result.added} responder(s) to the incident roster.`;
            });
          }}
        >
          <div className="space-y-1">
            <FieldLabel htmlFor="promote-incident">Promote responders to</FieldLabel>
            <Select
              id="promote-incident"
              value={incidentId}
              disabled={pending}
              onChange={(e) => setIncidentId(e.target.value)}
            >
              <option value="">New incident from this callout</option>
              {activeIncidents.map((incident) => (
                <option key={incident.id} value={incident.id}>
                  {incident.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor="promote-kind">Mission kind</FieldLabel>
            <Select
              id="promote-kind"
              value={missionKind}
              disabled={pending || Boolean(incidentId)}
              onChange={(e) => setMissionKind(e.target.value)}
            >
              {MISSION_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {MISSION_KIND_LABELS[kind]}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" size="sm" disabled={pending}>
            Promote
          </Button>
        </form>
        {callout.incident_id ? (
          <p className="text-sm">
            Linked incident:{" "}
            <Link className="text-primary underline" href={`/incidents/${callout.incident_id}`}>
              open board
            </Link>
          </p>
        ) : null}
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
        {error ? <FieldError>{error}</FieldError> : null}
      </CardContent>
    </Card>
  );
}

export function CalloutBoard({
  callout,
  recipients,
  deliveries,
  canManage,
  currentProfileId,
  activeIncidents,
}: {
  callout: Callout;
  recipients: CalloutRecipient[];
  deliveries: MessageDelivery[];
  canManage: boolean;
  currentProfileId: string;
  activeIncidents: { id: string; name: string }[];
}) {
  const router = useRouter();
  const counts = useMemo(() => countCalloutResponses(recipients), [recipients]);
  const mine = recipients.find((row) => row.profile_id === currentProfileId) ?? null;

  useEffect(() => {
    if (callout.status !== "open") return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [callout.status, router]);

  const grouped = useMemo(() => {
    const map = new Map<CalloutResponseStatus, CalloutRecipient[]>();
    for (const status of CALLOUT_RESPONSE_STATUSES) map.set(status, []);
    for (const row of recipients) map.get(row.response_status)?.push(row);
    for (const list of map.values()) list.sort((a, b) => recipientName(a).localeCompare(recipientName(b)));
    return map;
  }, [recipients]);

  return (
    <div className="container mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-bold">{callout.title}</h1>
            <Badge variant={callout.status === "open" ? "default" : "secondary"}>
              {CALLOUT_STATUS_LABELS[callout.status]}
            </Badge>
            <Badge variant={callout.urgency === "emergency" ? "destructive" : "outline"}>
              {CALLOUT_URGENCY_LABELS[callout.urgency]}
            </Badge>
          </div>
          {callout.message ? <p className="max-w-3xl text-muted-foreground">{callout.message}</p> : null}
          <p className="mt-1 text-xs text-muted-foreground">
            Created {formatDateTime(callout.created_at)}
            {callout.mutual_aid_note ? ` · Mutual aid: ${callout.mutual_aid_note}` : ""}
            {callout.status === "open" ? ` · Auto-refreshing every ${REFRESH_MS / 1000}s` : ""}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/callouts">All callouts</Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {BOARD_ORDER.map((status) => (
          <div key={status} className={cn("rounded-md border p-3", STATUS_TONE[status])}>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {CALLOUT_RESPONSE_LABELS[status]}
            </p>
            <p className="text-2xl font-bold">{counts[status]}</p>
          </div>
        ))}
      </div>

      {mine && callout.status === "open" ? <SelfResponse calloutId={callout.id} mine={mine} /> : null}
      {canManage ? <ManageActions callout={callout} activeIncidents={activeIncidents} /> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {BOARD_ORDER.filter((status) => (grouped.get(status)?.length ?? 0) > 0).map((status) => (
          <Card key={status}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {CALLOUT_RESPONSE_LABELS[status]} ({grouped.get(status)?.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {grouped.get(status)?.map((row) => (
                  <li key={row.id} className="py-1.5 text-sm">
                    <p className="font-medium">{recipientName(row)}</p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        etaLabel(row),
                        row.responded_at ? `at ${formatClockTime(row.responded_at)}` : null,
                        row.response_note || null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
      {recipients.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No members paged yet{callout.status === "draft" ? " — send the callout to page members." : "."}
        </p>
      ) : null}

      {canManage && deliveries.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Message log</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-xs">
              {deliveries.map((row) => (
                <li key={row.id} className="flex flex-wrap gap-x-3 py-1">
                  <span className="w-28 text-muted-foreground">{formatDateTime(row.created_at)}</span>
                  <span className="w-12 uppercase">{row.channel}</span>
                  <span className="min-w-0 flex-1 truncate">{row.to_address || "—"}</span>
                  <span className={cn(row.status === "failed" && "text-destructive")}>{row.status}</span>
                  {row.error_message ? (
                    <span className="w-full text-muted-foreground">{row.error_message}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
