import { redirect } from "next/navigation";
import { programModuleHref } from "@/lib/program-module-href";

export default async function ModulePage({
  params,
}: {
  params: Promise<{ id: string; moduleId: string }>;
}) {
  const { id, moduleId } = await params;
  redirect(programModuleHref(id, moduleId));
}
