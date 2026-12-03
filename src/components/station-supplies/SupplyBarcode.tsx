"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import { cn } from "@/lib/cn";

type Props = {
  value: string;
  className?: string;
  /** Height of the bars in px (not including the text). */
  height?: number;
  /** Show the human-readable value under the bars. */
  displayValue?: boolean;
};

/** Renders a scannable Code 128 barcode for a catalog item. */
export function SupplyBarcode({
  value,
  className,
  height = 40,
  displayValue = true,
}: Props) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!ref.current || !value.trim()) return;
    try {
      JsBarcode(ref.current, value.trim(), {
        format: "CODE128",
        displayValue,
        fontSize: 12,
        height,
        margin: 0,
        background: "transparent",
        lineColor: "currentColor",
      });
    } catch {
      // Invalid barcode content — leave the SVG empty.
    }
  }, [value, height, displayValue]);

  if (!value.trim()) return null;

  return <svg ref={ref} className={cn("text-foreground", className)} aria-label={`Barcode ${value}`} />;
}
