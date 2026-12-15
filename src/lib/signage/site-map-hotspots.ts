import type { SignageSiteMapKey } from "@/lib/signage-types";

/** Percent of image width/height (0–100). */
export type SiteMapHotspot = {
  /** Stable id used for matching against signage room names. */
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * Name fragments that map a signage room to a hotspot id.
 * Matching is case-insensitive substring against room.name / outlook_upn.
 */
export const SITE_MAP_ROOM_MATCHERS: Record<string, string[]> = {
  pike_pole: ["pike pole", "conferencer5"],
  axe: ["axe room", "axe", "conferencer6"],
  halligan: ["halligan"],
  sim_lab: ["sim lab", "simlab"],
  boardroom: ["board room", "boardroom"],
  doc: ["doc"],
  ladder: ["ladder", "lcr@"],
  engine: ["engine", "conferencer7"],
  medic: ["medic", "mcr@"],
  production: ["production"],
};

/** Cropped map hotspots derived from the colored room fills on each PNG. */
export const SITE_MAP_HOTSPOTS: Record<SignageSiteMapKey, SiteMapHotspot[]> = {
  hq: [
    { id: "doc", left: 38.5, top: 22.9, width: 32.6, height: 14.4 },
    { id: "ladder", left: 16.9, top: 29.7, width: 17.3, height: 7.3 },
    { id: "production", left: 25.7, top: 46.3, width: 8.4, height: 14.6 },
    { id: "medic", left: 16.9, top: 69.0, width: 8.0, height: 6.7 },
    { id: "engine", left: 43.7, top: 79.9, width: 15.0, height: 7.5 },
  ],
  training_center: [
    { id: "pike_pole", left: 2.6, top: 4.1, width: 51.0, height: 28.7 },
    { id: "axe", left: 2.6, top: 33.0, width: 25.4, height: 15.9 },
    { id: "boardroom", left: 42.3, top: 33.2, width: 11.1, height: 11.1 },
    { id: "sim_lab", left: 2.6, top: 53.2, width: 13.9, height: 20.2 },
    { id: "halligan", left: 17.1, top: 53.2, width: 14.1, height: 18.6 },
  ],
  training_center_alt: [
    { id: "pike_pole", left: 48.4, top: 7.6, width: 39.4, height: 27.0 },
    { id: "axe", left: 48.4, top: 34.8, width: 19.5, height: 15.0 },
    { id: "doc", left: 25.8, top: 23.9, width: 21.8, height: 15.0 },
    { id: "ladder", left: 11.3, top: 30.9, width: 11.6, height: 7.6 },
    { id: "boardroom", left: 78.9, top: 35.0, width: 8.5, height: 10.3 },
    { id: "production", left: 17.3, top: 48.2, width: 5.6, height: 15.1 },
    { id: "sim_lab", left: 48.4, top: 53.8, width: 10.7, height: 19.0 },
    { id: "halligan", left: 59.5, top: 53.8, width: 11.0, height: 17.5 },
    { id: "engine", left: 29.3, top: 83.1, width: 10.1, height: 7.8 },
  ],
};

export function matchSiteMapHotspotId(roomName: string, outlookUpn?: string | null): string | null {
  const haystack = `${roomName} ${outlookUpn ?? ""}`.toLowerCase();
  for (const [id, fragments] of Object.entries(SITE_MAP_ROOM_MATCHERS)) {
    if (fragments.some((fragment) => haystack.includes(fragment))) return id;
  }
  return null;
}
