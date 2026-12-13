import Link from "next/link";
import { Award } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { loadCurrentClient } from "@/lib/clients-server";
import { orgProfileUsesShifts } from "@/lib/org-profiles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingPersonnelRanksTable } from "@/lib/supabase/errors";
import { PERSONNEL_RANK_SELECT, type PersonnelRank } from "@/lib/ranks-types";
import { RanksAdmin } from "@/components/RanksAdmin";
import { Button } from "@/components/ui/Button";

export default async function AdminRanksPage() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const client = await loadCurrentClient();
  const usesShifts = orgProfileUsesShifts(client?.org_profile);

  const { data, error } = await supabase
    .from("personnel_ranks")
    .select(PERSONNEL_RANK_SELECT)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (isMissingPersonnelRanksTable(error)) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-2 text-3xl font-bold">Ranks</h1>
        <p className="text-muted-foreground">
          Database not set up yet. Run{" "}
          <code className="rounded bg-muted px-1">
            supabase/migrations/20260922230000_personnel_ranks.sql
          </code>
          , then refresh this page.
        </p>
        <Button variant="outline" asChild className="mt-4">
          <Link href="/admin">Back to admin</Link>
        </Button>
      </div>
    );
  }
  if (error) throw error;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-3">
            <Award className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold">{usesShifts ? "Ranks" : "Roles"}</h1>
          </div>
          <p className="text-lg text-muted-foreground">
            {usesShifts
              ? "Define department ranks used on personnel files, including title and swing-up options."
              : "Define member roles used on personnel files. SAR organizations do not use platoon shifts."}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/admin">Back to admin</Link>
        </Button>
      </div>

      <RanksAdmin ranks={(data ?? []) as PersonnelRank[]} usesShifts={usesShifts} />
    </div>
  );
}
