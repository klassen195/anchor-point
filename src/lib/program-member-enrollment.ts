import { createSupabaseServiceClient } from "@/lib/supabase/admin";

/** When a module is added to a program, keep fully enrolled students in the whole program. */
export async function enrollFullyEnrolledProgramMembersInModule(input: {
  programId: string;
  moduleId: string;
}): Promise<{ error: string | null }> {
  const admin = createSupabaseServiceClient();

  const { data: program, error: programError } = await admin
    .from("programs")
    .select("client_id")
    .eq("id", input.programId)
    .maybeSingle();
  if (programError) return { error: programError.message };
  if (!program?.client_id) return { error: "Program not found." };

  const { data: programModuleRows, error: modulesError } = await admin
    .from("program_modules")
    .select("module_id")
    .eq("program_id", input.programId);
  if (modulesError) return { error: modulesError.message };

  const otherModuleIds = (programModuleRows ?? [])
    .map((row) => row.module_id as string)
    .filter((moduleId) => moduleId !== input.moduleId);
  if (otherModuleIds.length === 0) return { error: null };

  const { data: enrollmentRows, error: enrollmentError } = await admin
    .from("module_enrollments")
    .select("user_id, module_id")
    .in("module_id", otherModuleIds);
  if (enrollmentError) return { error: enrollmentError.message };

  const modulesByUser = new Map<string, Set<string>>();
  for (const row of enrollmentRows ?? []) {
    const userId = row.user_id as string;
    const moduleIds = modulesByUser.get(userId) ?? new Set<string>();
    moduleIds.add(row.module_id as string);
    modulesByUser.set(userId, moduleIds);
  }

  const fullyEnrolledUserIds = [...modulesByUser.entries()]
    .filter(([, moduleIds]) => otherModuleIds.every((moduleId) => moduleIds.has(moduleId)))
    .map(([userId]) => userId);
  if (fullyEnrolledUserIds.length === 0) return { error: null };

  const enrolledAt = new Date().toISOString();
  const { error: enrollError } = await admin.from("module_enrollments").upsert(
    fullyEnrolledUserIds.map((userId) => ({
      module_id: input.moduleId,
      user_id: userId,
      enrolled_at: enrolledAt,
      client_id: program.client_id as string,
    })),
    { onConflict: "module_id,user_id" }
  );

  return { error: enrollError?.message ?? null };
}
