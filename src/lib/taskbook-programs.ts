import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

/** Enroll a user in every published program linked to a taskbook type. */
export async function enrollUserInTaskbookPrograms(input: {
  profileId: string;
  clientId: string;
  taskbookTypeId: string;
}): Promise<{ programIds: string[]; error: string | null }> {
  const admin = createSupabaseServiceClient();

  const { data: programs, error: programsError } = await admin
    .from("programs")
    .select("id")
    .eq("client_id", input.clientId)
    .eq("taskbook_type_id", input.taskbookTypeId)
    .eq("status", "published");

  if (programsError) return { programIds: [], error: programsError.message };

  const programIds = (programs ?? []).map((row) => row.id as string);
  if (programIds.length === 0) return { programIds: [], error: null };

  const { data: programModuleRows, error: modulesError } = await admin
    .from("program_modules")
    .select("program_id, module_id")
    .in("program_id", programIds);

  if (modulesError) return { programIds: [], error: modulesError.message };

  const moduleIds = [
    ...new Set((programModuleRows ?? []).map((row) => row.module_id as string)),
  ];
  if (moduleIds.length === 0) return { programIds, error: null };

  const enrolledAt = new Date().toISOString();
  const { error: enrollError } = await admin.from("module_enrollments").upsert(
    moduleIds.map((moduleId) => ({
      module_id: moduleId,
      user_id: input.profileId,
      enrolled_at: enrolledAt,
      client_id: input.clientId,
    })),
    { onConflict: "module_id,user_id" }
  );

  if (enrollError) return { programIds: [], error: enrollError.message };
  return { programIds, error: null };
}

/** Look up taskbook type by name within a client, then enroll. */
export async function enrollUserInTaskbookProgramsByName(input: {
  profileId: string;
  clientId: string;
  taskbookTypeName: string;
}): Promise<{ programIds: string[]; error: string | null }> {
  const admin = createSupabaseServiceClient();
  const { data: typeRow, error } = await admin
    .from("taskbook_types")
    .select("id")
    .eq("client_id", input.clientId)
    .eq("name", input.taskbookTypeName)
    .maybeSingle();

  if (error) return { programIds: [], error: error.message };
  if (!typeRow?.id) return { programIds: [], error: null };

  return enrollUserInTaskbookPrograms({
    profileId: input.profileId,
    clientId: input.clientId,
    taskbookTypeId: typeRow.id as string,
  });
}

/** When a module is linked to a gated program, enroll everyone with an active book. */
export async function enrollActiveTaskbookHoldersInModule(input: {
  programId: string;
  moduleId: string;
}): Promise<{ error: string | null }> {
  const admin = createSupabaseServiceClient();

  const { data: program, error: programError } = await admin
    .from("programs")
    .select("id, client_id, taskbook_type_id, status")
    .eq("id", input.programId)
    .maybeSingle();

  if (programError) return { error: programError.message };
  if (!program?.taskbook_type_id || program.status !== "published") {
    return { error: null };
  }

  const { data: typeRow, error: typeError } = await admin
    .from("taskbook_types")
    .select("id, name, client_id")
    .eq("id", program.taskbook_type_id)
    .maybeSingle();

  if (typeError) return { error: typeError.message };
  if (!typeRow) return { error: null };

  const { data: holders, error: holdersError } = await admin
    .from("personnel_taskbooks")
    .select("profile_id")
    .eq("client_id", typeRow.client_id)
    .eq("rank", typeRow.name)
    .eq("status", "active");

  if (holdersError) return { error: holdersError.message };

  const profileIds = [
    ...new Set((holders ?? []).map((row) => row.profile_id as string)),
  ];
  if (profileIds.length === 0) return { error: null };

  const enrolledAt = new Date().toISOString();
  const { error: enrollError } = await admin.from("module_enrollments").upsert(
    profileIds.map((profileId) => ({
      module_id: input.moduleId,
      user_id: profileId,
      enrolled_at: enrolledAt,
      client_id: program.client_id as string,
    })),
    { onConflict: "module_id,user_id" }
  );

  return { error: enrollError?.message ?? null };
}

export async function userHasActiveTaskbookForType(
  supabase: SupabaseClient,
  userId: string,
  taskbookTypeId: string
): Promise<boolean> {
  const { data: typeRow, error: typeError } = await supabase
    .from("taskbook_types")
    .select("id, name, client_id")
    .eq("id", taskbookTypeId)
    .maybeSingle();

  if (typeError || !typeRow) return false;

  const { data: book, error } = await supabase
    .from("personnel_taskbooks")
    .select("id")
    .eq("profile_id", userId)
    .eq("rank", typeRow.name)
    .eq("status", "active")
    .maybeSingle();

  if (error) return false;
  return Boolean(book);
}

export function programRequiresTaskbook(
  program: { taskbook_type_id?: string | null }
): boolean {
  return Boolean(program.taskbook_type_id);
}
