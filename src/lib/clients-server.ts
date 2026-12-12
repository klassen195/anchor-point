import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth";
import { CLIENT_SELECT, normalizeClientCode, type Client } from "@/lib/clients";

export async function resolveClientIdByCode(code: string): Promise<string | null> {
  const normalized = normalizeClientCode(code);
  if (!normalized) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("resolve_client_id_by_code", {
    p_code: normalized,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/** Acting client row (org profile, map defaults, agency name) for the current session. */
export const loadCurrentClient = cache(async (): Promise<Client | null> => {
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated") return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .select(CLIENT_SELECT)
    .eq("id", ctx.clientId)
    .maybeSingle();
  if (error || !data) return null;
  return data as Client;
});

export async function assertClientMembership(input: {
  profileClientId: string | null | undefined;
  clientCode: string;
  isPlatformAdmin?: boolean;
}): Promise<{ clientId: string } | { error: string }> {
  const clientId = await resolveClientIdByCode(input.clientCode);
  if (!clientId) {
    return { error: "Invalid Client ID. Check the code from your administrator." };
  }
  if (input.isPlatformAdmin) {
    return { clientId };
  }
  if (!input.profileClientId || input.profileClientId !== clientId) {
    return { error: "This account does not belong to that Client ID." };
  }
  return { clientId };
}
