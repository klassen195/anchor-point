import { notFound } from "next/navigation";
import { currentUserHasCapability, requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadCalloutBoard } from "@/lib/callouts";
import { CalloutBoard } from "@/app/callouts/[id]/CalloutBoard";

export const dynamic = "force-dynamic";

export default async function CalloutBoardPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireCapability("access_callouts");
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const board = await loadCalloutBoard(supabase, id);
  if (!board) notFound();

  const canManage = await currentUserHasCapability("manage_callouts");
  const { data: incidents } = canManage
    ? await supabase
        .from("incidents")
        .select("id, name")
        .eq("status", "active")
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <CalloutBoard
      callout={board.callout}
      recipients={board.recipients}
      deliveries={board.deliveries}
      canManage={canManage}
      currentProfileId={profile.id}
      activeIncidents={(incidents ?? []) as { id: string; name: string }[]}
    />
  );
}
