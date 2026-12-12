import Link from "next/link";
import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listTeams } from "@/lib/teams";
import { listQualifications } from "@/lib/qualifications";
import { messagingConfigured } from "@/lib/messaging";
import { CalloutForm } from "@/app/callouts/new/CalloutForm";
import { Button } from "@/components/ui/Button";

export default async function NewCalloutPage() {
  await requireCapability("access_callouts");
  await requireCapability("manage_callouts");
  const supabase = await createSupabaseServerClient();
  const [teams, { rows: qualifications }] = await Promise.all([
    listTeams(supabase, { activeOnly: true }),
    listQualifications(supabase, { activeOnly: true }),
  ]);
  const configured = messagingConfigured();

  return (
    <div className="container mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mb-2 text-3xl font-bold">New callout</h1>
          <p className="text-muted-foreground">
            Choose who to page, then send. Members get a link to respond with an ETA, acknowledge,
            or mark unavailable.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/callouts">Cancel</Link>
        </Button>
      </div>
      {!configured.sms || !configured.email ? (
        <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {!configured.sms && !configured.email
            ? "SMS and email providers are not configured; messages will be logged as skipped."
            : !configured.sms
              ? "SMS provider is not configured; members preferring text will receive email instead when possible."
              : "Email provider is not configured; email messages will be logged as skipped."}
        </p>
      ) : null}
      <CalloutForm
        teams={teams.map((team) => ({ id: team.id, name: team.name }))}
        qualifications={qualifications.map((q) => ({ id: q.id, name: q.name }))}
      />
    </div>
  );
}
