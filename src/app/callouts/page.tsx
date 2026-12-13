import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { getAuthContext } from "@/lib/auth";
import { currentUserHasCapability, requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listCallouts } from "@/lib/callouts";
import {
  CALLOUT_RESPONSE_LABELS,
  CALLOUT_STATUS_LABELS,
  CALLOUT_URGENCY_LABELS,
  type Callout,
  type CalloutResponseStatus,
} from "@/lib/callouts-types";
import { formatDateTime } from "@/lib/dates";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

function CalloutList({
  callouts,
  empty,
  myStatusById,
}: {
  callouts: Callout[];
  empty: string;
  myStatusById: Map<string, CalloutResponseStatus>;
}) {
  if (callouts.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="divide-y rounded-md border">
      {callouts.map((callout) => {
        const mine = myStatusById.get(callout.id);
        const needsMine = mine === "pending";
        return (
          <li key={callout.id}>
            <Link
              href={`/callouts/${callout.id}`}
              className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-accent ${
                needsMine ? "bg-red-50/80" : ""
              }`}
            >
              <div className="min-w-0">
                <p className="font-medium">{callout.title}</p>
                <p className="text-sm text-muted-foreground">
                  {formatDateTime(callout.created_at)}
                  {callout.message ? ` · ${callout.message.slice(0, 80)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {mine ? (
                  <Badge variant={needsMine ? "destructive" : "secondary"}>
                    You: {CALLOUT_RESPONSE_LABELS[mine]}
                  </Badge>
                ) : null}
                {callout.urgency !== "routine" ? (
                  <Badge variant={callout.urgency === "emergency" ? "destructive" : "outline"}>
                    {CALLOUT_URGENCY_LABELS[callout.urgency]}
                  </Badge>
                ) : null}
                <Badge variant={callout.status === "open" ? "default" : "secondary"}>
                  {CALLOUT_STATUS_LABELS[callout.status]}
                </Badge>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function CalloutsPage() {
  await requireCapability("access_callouts");
  const canManage = await currentUserHasCapability("manage_callouts");
  const ctx = await getAuthContext();
  const supabase = await createSupabaseServerClient();
  const callouts = await listCallouts(supabase);

  const myStatusById = new Map<string, CalloutResponseStatus>();
  if (ctx.kind === "authenticated") {
    const openIds = callouts.filter((c) => c.status === "open").map((c) => c.id);
    if (openIds.length > 0) {
      const { data } = await supabase
        .from("callout_recipients")
        .select("callout_id, response_status")
        .eq("profile_id", ctx.profile.id)
        .in("callout_id", openIds);
      for (const row of data ?? []) {
        myStatusById.set(row.callout_id, row.response_status as CalloutResponseStatus);
      }
    }
  }

  const active = callouts.filter((c) => c.status === "open" || c.status === "draft");
  const closed = callouts.filter((c) => c.status === "closed" || c.status === "cancelled");

  return (
    <div className="container mx-auto max-w-5xl px-4 py-10">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-3">
            <Megaphone className="h-7 w-7 text-primary" />
            <h1 className="text-3xl font-bold">Callouts</h1>
          </div>
          <p className="max-w-2xl text-muted-foreground">
            {canManage
              ? "Page members by text and email, track who is responding, and roll responders onto a mission roster."
              : "Open callouts you were paged on. Respond with an ETA, acknowledge, or mark unavailable."}
          </p>
        </div>
        {canManage ? (
          <Button asChild>
            <Link href="/callouts/new">
              <Plus className="h-4 w-4" />
              New callout
            </Link>
          </Button>
        ) : null}
      </div>

      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold">Open</h2>
        <CalloutList
          callouts={active}
          empty="No open callouts."
          myStatusById={myStatusById}
        />
      </section>

      {closed.length > 0 ? (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Closed</h2>
          <CalloutList callouts={closed} empty="" myStatusById={myStatusById} />
        </section>
      ) : null}
    </div>
  );
}
