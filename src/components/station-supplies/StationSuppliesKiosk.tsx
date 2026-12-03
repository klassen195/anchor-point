"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import type {
  StationSupplyKioskItem,
  StationSupplyKioskNeededLine,
  StationSupplyKioskPayload,
} from "@/lib/station-supplies-types";
import { cn } from "@/lib/cn";

type Props = {
  token: string;
  initial: StationSupplyKioskPayload;
};

export function StationSuppliesKiosk({ token, initial }: Props) {
  const [payload, setPayload] = useState(initial);
  const [scanValue, setScanValue] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const lookupInputRef = useRef<HTMLInputElement>(null);

  const itemsByBarcode = useMemo(() => {
    const map = new Map<string, StationSupplyKioskItem>();
    for (const item of payload.items) {
      map.set(item.barcode.trim().toLowerCase(), item);
    }
    return map;
  }, [payload.items]);

  const lookupResults = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    if (!q) return payload.items;
    return payload.items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        item.unit.toLowerCase().includes(q)
    );
  }, [lookupQuery, payload.items]);

  useEffect(() => {
    if (lookupOpen) return;
    inputRef.current?.focus();
  }, [payload.needed.length, feedback, lookupOpen]);

  useEffect(() => {
    if (!lookupOpen) return;
    const id = window.setTimeout(() => lookupInputRef.current?.focus(), 180);
    return () => window.clearTimeout(id);
  }, [lookupOpen]);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const res = await fetch(`/api/station-supplies/kiosk/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const next = (await res.json()) as StationSupplyKioskPayload;
        if (!cancelled) setPayload(next);
      } catch {
        /* ignore refresh errors on kiosk */
      }
    };
    const id = window.setInterval(refresh, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [token]);

  function flash(kind: "ok" | "error", text: string) {
    setFeedback({ kind, text });
    window.setTimeout(() => setFeedback(null), 2500);
  }

  async function postKiosk(
    body: Record<string, unknown>
  ): Promise<StationSupplyKioskPayload> {
    const res = await fetch(`/api/station-supplies/kiosk/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payloadBody = (await res.json().catch(() => ({}))) as StationSupplyKioskPayload & {
      error?: string;
    };
    if (!res.ok) {
      if (res.status === 429) {
        throw new Error(payloadBody.error || "Too many requests. Try again shortly.");
      }
      throw new Error(payloadBody.error || "Failed to update list.");
    }
    return payloadBody;
  }

  async function addItem(item: StationSupplyKioskItem) {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const next = await postKiosk({ itemId: item.id, quantity: 1 });
      setPayload(next);
      flash("ok", `Added ${item.name}`);
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to add item.");
    } finally {
      setBusy(false);
      if (!lookupOpen) inputRef.current?.focus();
    }
  }

  async function setLineQuantity(line: StationSupplyKioskNeededLine, quantity: number) {
    if (busy) return;
    const nextQty = Math.max(0, Math.floor(quantity) || 0);
    setBusy(true);
    setFeedback(null);
    try {
      const next = await postKiosk({
        action: "setQuantity",
        itemId: line.itemId ?? undefined,
        lineId: line.lineId,
        quantity: nextQty,
      });
      setPayload(next);
      if (nextQty === 0) {
        flash("ok", `Removed ${line.name}`);
      }
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to update quantity.");
    } finally {
      setBusy(false);
      if (!lookupOpen) inputRef.current?.focus();
    }
  }

  function addBarcode(raw: string) {
    const barcode = raw.trim();
    if (!barcode) return;

    const item = itemsByBarcode.get(barcode.toLowerCase());
    if (!item) {
      flash("error", `Unknown barcode: ${barcode}`);
      setScanValue("");
      return;
    }

    setScanValue("");
    void addItem(item);
  }

  function closeLookup() {
    setLookupOpen(false);
    setLookupQuery("");
    window.setTimeout(() => inputRef.current?.focus(), 180);
  }

  return (
    <div className="relative flex min-h-full flex-col bg-zinc-950 text-zinc-50">
      <header className="border-b border-zinc-800 px-6 py-5 pr-16">
        <p className="text-sm uppercase tracking-[0.2em] text-zinc-400">Station Supplies</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{payload.locationName}</h1>
        <p className="mt-1 text-sm text-zinc-400">{payload.deviceName}</p>
      </header>

      <div className="relative flex flex-1 flex-col">
        {payload.locationLogoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={payload.locationLogoUrl}
            alt=""
            aria-hidden
            className="pointer-events-none absolute left-4 top-4 h-[18.375rem] w-[18.375rem] object-contain opacity-40 sm:h-[21rem] sm:w-[21rem]"
          />
        ) : null}

        <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-6 pr-16">
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            addBarcode(scanValue);
          }}
        >
          <label htmlFor="barcode-scan" className="text-sm font-medium text-zinc-300">
            Scan barcode
          </label>
          <input
            ref={inputRef}
            id="barcode-scan"
            value={scanValue}
            onChange={(e) => setScanValue(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            disabled={busy || lookupOpen}
            placeholder="Ready for scanner…"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-4 font-mono text-xl text-zinc-50 outline-none ring-emerald-500 focus:ring-2"
          />
          <p className="text-xs text-zinc-500">
            Scanned items stay on this station’s needs list until logistics delivers and clears it.
            Use + / − on the list to fix mistakes, or Remove to take an item off. If the scanner
            fails, tap Lookup on the right.
          </p>
        </form>

        {feedback ? (
          <p
            className={
              feedback.kind === "ok"
                ? "rounded-lg bg-emerald-950 px-4 py-3 text-emerald-300"
                : "rounded-lg bg-red-950 px-4 py-3 text-red-300"
            }
            role="status"
          >
            {feedback.text}
          </p>
        ) : null}

        <section className="flex-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-medium">Needs list</h2>
            <span className="text-sm text-zinc-500">
              {payload.needed.length === 0
                ? "Empty"
                : `${payload.needed.length} item${payload.needed.length === 1 ? "" : "s"}`}
            </span>
          </div>

          {payload.needed.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-700 px-6 py-16 text-center text-zinc-500">
              Nothing requested yet. Scan a supply to add it.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800 overflow-hidden rounded-xl border border-zinc-800">
              {payload.needed.map((line) => (
                <li
                  key={line.lineId}
                  className="flex flex-wrap items-center gap-3 bg-zinc-900/60 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{line.name}</div>
                    <div className="truncate font-mono text-xs text-zinc-500">
                      {line.barcode}
                      {line.unit ? ` · ${line.unit}` : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="h-11 w-11 rounded-md border border-zinc-700 text-xl active:bg-zinc-800"
                      disabled={busy}
                      onClick={() => void setLineQuantity(line, line.quantity - 1)}
                      aria-label={`Decrease ${line.name}`}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      defaultValue={line.quantity}
                      key={`${line.lineId}-${line.quantity}`}
                      disabled={busy}
                      onBlur={(e) => {
                        const value = Math.floor(Number(e.target.value));
                        if (!Number.isFinite(value) || value === line.quantity) return;
                        void setLineQuantity(line, value < 1 ? 0 : value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.currentTarget.blur();
                      }}
                      className="w-16 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-2 text-center text-lg tabular-nums"
                      aria-label={`${line.name} quantity`}
                    />
                    <button
                      type="button"
                      className="h-11 w-11 rounded-md border border-zinc-700 text-xl active:bg-zinc-800"
                      disabled={busy}
                      onClick={() => void setLineQuantity(line, line.quantity + 1)}
                      aria-label={`Increase ${line.name}`}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="ml-1 text-sm text-red-400"
                      disabled={busy}
                      onClick={() => void setLineQuantity(line, 0)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={lookupOpen}
        aria-controls="kiosk-lookup-panel"
        disabled={busy}
        onClick={() => setLookupOpen(true)}
        className={cn(
          "fixed top-[12%] bottom-[12%] right-0 z-30 flex w-12 items-center justify-center rounded-l-2xl border border-r-0 border-emerald-600/50 bg-emerald-700 text-emerald-50 shadow-lg transition active:bg-emerald-600",
          lookupOpen && "pointer-events-none opacity-0"
        )}
      >
        <span className="flex rotate-180 items-center gap-3 text-sm font-semibold tracking-[0.25em] uppercase [writing-mode:vertical-rl]">
          <Search className="h-5 w-5 rotate-90" aria-hidden />
          Lookup
        </span>
      </button>

      <div
        className={cn(
          "fixed inset-0 z-40 transition-opacity duration-200",
          lookupOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        )}
        aria-hidden={!lookupOpen}
      >
        <button
          type="button"
          className="absolute inset-0 bg-black/60"
          aria-label="Close lookup"
          onClick={closeLookup}
        />
        <aside
          id="kiosk-lookup-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Supply lookup"
          className={cn(
            "absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-zinc-700 bg-zinc-900 shadow-2xl transition-transform duration-200 ease-out",
            lookupOpen ? "translate-x-0" : "translate-x-full"
          )}
        >
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-4">
            <div>
              <h2 className="text-lg font-semibold">Lookup supplies</h2>
              <p className="text-sm text-zinc-400">Search and tap to add to the needs list</p>
            </div>
            <button
              type="button"
              onClick={closeLookup}
              className="rounded-lg border border-zinc-700 p-2 text-zinc-300 active:bg-zinc-800"
              aria-label="Close lookup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="border-b border-zinc-800 px-4 py-3">
            <label htmlFor="kiosk-lookup-search" className="sr-only">
              Search supplies
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                ref={lookupInputRef}
                id="kiosk-lookup-search"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Name or barcode…"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-3 pr-3 pl-10 text-base text-zinc-50 outline-none ring-emerald-500 focus:ring-2"
              />
            </div>
          </div>

          <ul className="flex-1 overflow-y-auto overscroll-contain">
            {lookupResults.length === 0 ? (
              <li className="px-4 py-10 text-center text-sm text-zinc-500">
                {payload.items.length === 0
                  ? "No catalog items available."
                  : "No matching supplies."}
              </li>
            ) : (
              lookupResults.map((item) => {
                const onList = payload.needed.some((line) => line.itemId === item.id);
                return (
                  <li key={item.id} className="border-b border-zinc-800">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void addItem(item)}
                      className="flex w-full items-start justify-between gap-3 px-4 py-4 text-left active:bg-zinc-800"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-zinc-50">{item.name}</div>
                        <div className="mt-0.5 font-mono text-xs text-zinc-500">
                          {item.barcode}
                          {item.unit ? ` · ${item.unit}` : null}
                          {onList ? " · already on list" : null}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-emerald-950 px-2 py-1 text-xs font-medium text-emerald-300">
                        {onList ? "Add more" : "Add"}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </aside>
      </div>
    </div>
  );
}
