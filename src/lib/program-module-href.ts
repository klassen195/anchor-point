export function programModuleHref(programId: string, moduleId: string) {
  return `/programs/${programId}?module=${encodeURIComponent(moduleId)}`;
}
