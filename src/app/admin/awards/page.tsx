import Link from "next/link";
import { Medal } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingRecognitionAwardsTable } from "@/lib/supabase/errors";
import {
  RECOGNITION_AWARD_SELECT,
  type RecognitionAward,
} from "@/lib/recognition-awards-types";
import { AwardsAdmin } from "@/components/AwardsAdmin";
import { Button } from "@/components/ui/Button";

export default async function AdminAwardsPage() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("recognition_awards")
    .select(RECOGNITION_AWARD_SELECT)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (isMissingRecognitionAwardsTable(error)) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-2 text-3xl font-bold">Awards</h1>
        <p className="text-muted-foreground">
          Database not set up yet. Run{" "}
          <code className="rounded bg-muted px-1">
            supabase/migrations/20261212200000_recognition_awards_per_client.sql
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
            <Medal className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold">Awards</h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Define recognition awards for this organization. New clients start with an empty list.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/admin">Back to admin</Link>
        </Button>
      </div>

      <AwardsAdmin awards={(data ?? []) as RecognitionAward[]} />
    </div>
  );
}
