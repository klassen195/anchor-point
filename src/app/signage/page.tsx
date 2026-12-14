import { Monitor } from "lucide-react";
import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingSignageTables, supabaseErrorMessage } from "@/lib/supabase/errors";
import { LOCATION_SELECT, type Location } from "@/lib/locations-types";
import {
  SIGNAGE_DISPLAY_SELECT,
  SIGNAGE_INTEGRATION_SELECT,
  SIGNAGE_ROOM_SELECT,
  toPublicSignageDisplay,
  type SignageDisplayRow,
  type SignageIntegration,
  type SignageIntegrationPublic,
  type SignageRoom,
} from "@/lib/signage-types";
import { SignageHub } from "@/components/SignageHub";
import { Button } from "@/components/ui/Button";
import Link from "next/link";

function toPublicIntegration(row: SignageIntegration): SignageIntegrationPublic {
  const { client_secret_encrypted, ...rest } = row;
  return {
    ...rest,
    has_client_secret: Boolean(client_secret_encrypted?.trim()),
  };
}

export default async function SignagePage() {
  await requireCapability("access_signage");
  const supabase = await createSupabaseServerClient();

  const [integrationRes, roomsRes, displaysRes, locationsRes] = await Promise.all([
    supabase.from("signage_integrations").select(SIGNAGE_INTEGRATION_SELECT).maybeSingle(),
    supabase
      .from("signage_rooms")
      .select(SIGNAGE_ROOM_SELECT)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("signage_displays")
      .select(SIGNAGE_DISPLAY_SELECT)
      .order("name", { ascending: true }),
    supabase
      .from("locations")
      .select(LOCATION_SELECT)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (isMissingSignageTables(integrationRes.error)) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-2 text-3xl font-bold">Signage</h1>
        <p className="text-muted-foreground">
          Database not set up yet. Run the signage migration, then refresh this page.
        </p>
        <Button variant="outline" asChild className="mt-4">
          <Link href="/">Back home</Link>
        </Button>
      </div>
    );
  }

  if (integrationRes.error) throw new Error(supabaseErrorMessage(integrationRes.error));
  if (roomsRes.error) throw new Error(supabaseErrorMessage(roomsRes.error));
  if (displaysRes.error) throw new Error(supabaseErrorMessage(displaysRes.error));

  const integration = integrationRes.data
    ? toPublicIntegration(integrationRes.data as SignageIntegration)
    : null;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-8">
        <div className="mb-2 flex items-center gap-3">
          <Monitor className="h-8 w-8 text-primary" />
          <h1 className="text-4xl font-bold">Signage</h1>
        </div>
        <p className="text-lg text-muted-foreground">
          Pull Outlook room resource calendars and publish BrightSign-friendly display URLs.
        </p>
      </div>

      <SignageHub
        integration={integration}
        rooms={(roomsRes.data ?? []) as SignageRoom[]}
        displays={((displaysRes.data ?? []) as SignageDisplayRow[]).map(toPublicSignageDisplay)}
        locations={(locationsRes.data ?? []) as Location[]}
      />
    </div>
  );
}
