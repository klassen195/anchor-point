import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listProgramTagDefinitions } from "@/lib/program-tags";
import { listTaskbookTypes } from "@/lib/taskbooks";
import { NewProgramForm } from "./ui";

export default async function NewProgramPage() {
  await requireCapability("author_training");
  const supabase = await createSupabaseServerClient();
  const [{ rows: tagCatalog }, { rows: taskbookTypes }] = await Promise.all([
    listProgramTagDefinitions(supabase, { activeOnly: true }),
    listTaskbookTypes(supabase, { activeOnly: true, withPrerequisites: false }),
  ]);

  return (
    <div className="container mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-2 text-4xl font-bold">Create program</h1>
      <p className="mb-8 text-lg text-muted-foreground">Add a new training program to the catalog.</p>
      <NewProgramForm
        tagCatalog={tagCatalog}
        taskbookTypes={taskbookTypes.map((type) => ({ id: type.id, name: type.name }))}
      />
    </div>
  );
}
