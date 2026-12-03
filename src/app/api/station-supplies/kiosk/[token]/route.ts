import { NextResponse } from "next/server";
import {
  addStationSupplyKioskItem,
  loadStationSupplyKioskByToken,
  setStationSupplyKioskItemQuantity,
} from "@/lib/station-supplies/kiosk";
import {
  allowStationSupplyKioskMiss,
  allowStationSupplyKioskRequest,
  allowStationSupplyKioskWrite,
} from "@/lib/station-supplies/kiosk-rate-limit";

export const dynamic = "force-dynamic";

function rateLimitedResponse(retryAfterSec: number) {
  return NextResponse.json(
    { error: "Too many requests. Try again shortly." },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const gate = allowStationSupplyKioskRequest(request.headers);
  if (!gate.ok) return rateLimitedResponse(gate.retryAfterSec);

  const { token } = await context.params;
  try {
    const payload = await loadStationSupplyKioskByToken(token);
    if (!payload) {
      const miss = allowStationSupplyKioskMiss(gate.ip);
      if (!miss.ok) return rateLimitedResponse(miss.retryAfterSec);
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
  const gate = allowStationSupplyKioskRequest(request.headers);
  if (!gate.ok) return rateLimitedResponse(gate.retryAfterSec);

  const write = allowStationSupplyKioskWrite(gate.ip);
  if (!write.ok) return rateLimitedResponse(write.retryAfterSec);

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
    if (message.includes("not found") || message.includes("inactive")) {
      const miss = allowStationSupplyKioskMiss(gate.ip);
      if (!miss.ok) return rateLimitedResponse(miss.retryAfterSec);
      return NextResponse.json({ error: message }, { status: 404 });
    }
    const status =
      message.includes("catalog") ||
      message.includes("required") ||
      message.includes("Quantity") ||
      message.includes("needs list")
        ? 400
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
