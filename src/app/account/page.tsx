import { requireUserProfile } from "@/lib/auth";
import { getProfileCapabilities } from "@/lib/capability-access";
import { CLIENT_MODULES, type ClientModuleKey } from "@/lib/client-modules";
import { loadClientModules } from "@/lib/client-modules-server";
import { loadUserNavPinnedModuleKeys } from "@/lib/nav-preferences-server";
import {
  navigableEnabledModuleKeys,
  resolveNavModulePins,
} from "@/lib/nav-preferences";
import { CustomizeNavModulesCard } from "@/components/CustomizeNavModules";
import { AccountPasswordForm } from "./ui";

export default async function AccountPage() {
  const profile = await requireUserProfile();
  const capabilities = await getProfileCapabilities(profile);
  const clientModules = await loadClientModules(profile.client_id);
  const moduleOrder = (
    clientModules.length > 0 ? clientModules.map((row) => row.module_key) : [...CLIENT_MODULES]
  ) as ClientModuleKey[];
  const enabledModules = Object.fromEntries(
    CLIENT_MODULES.map((key) => [key, Boolean(capabilities[key])])
  ) as Partial<Record<ClientModuleKey, boolean>>;
  const savedPins = await loadUserNavPinnedModuleKeys(profile.id);
  const { pinned } = resolveNavModulePins({
    savedPins,
    moduleOrder,
    enabledModules,
  });
  const availableKeys = navigableEnabledModuleKeys({ moduleOrder, enabledModules });

  return (
    <div className="container mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Account</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Signed in as {profile.email ?? profile.display_name ?? "member"}.
        </p>
      </div>
      <CustomizeNavModulesCard
        availableKeys={availableKeys}
        initialPinnedKeys={pinned}
      />
      <AccountPasswordForm />
    </div>
  );
}
