import { NextResponse } from "next/server";
import {
  addStationSupplyKioskItem,
  loadStationSupplyKioskByToken,
  setStationSupplyKioskItemQuantity,
} from "@/lib/station-supplies/kiosk";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    const payload = await loadStationSupplyKioskByToken(token);
    if (!payload) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load kiosk";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    const body = (await request.json()) as {
      action?: string;
      itemId?: string;
      lineId?: string;
      quantity?: number;
    };

    const action = body.action === "setQuantity" ? "setQuantity" : "add";

    if (action === "setQuantity") {
      const payload = await setStationSupplyKioskItemQuantity({
        token,
        itemId: body.itemId,
        lineId: body.lineId,
        quantity: Number(body.quantity ?? 0),
      });
      return NextResponse.json(payload, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const itemId = String(body.itemId ?? "").trim();
    if (!itemId) {
      return NextResponse.json({ error: "Item is required." }, { status: 400 });
    }

    const payload = await addStationSupplyKioskItem({
      token,
      itemId,
      quantity: body.quantity,
    });

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update list";
    const status =
      message.includes("not found") || message.includes("inactive")
        ? 404
        : message.includes("catalog") ||
            message.includes("required") ||
            message.includes("Quantity") ||
            message.includes("needs list")
          ? 400
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
