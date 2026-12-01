import { NextResponse } from "next/server";
import { loadKioskByToken } from "@/lib/signage/kiosk";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    const payload = await loadKioskByToken(token);
    if (!payload) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load display";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
