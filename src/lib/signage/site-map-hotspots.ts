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
    { id: "doc", left: 38.2, top: 22.3, width: 33.2, height: 15.1 },
    { id: "ladder", left: 16.3, top: 29.2, width: 18.2, height: 8.0 },
    { id: "production", left: 25.6, top: 46.2, width: 8.6, height: 14.8 },
    { id: "medic", left: 16.5, top: 68.6, width: 8.6, height: 7.5 },
    { id: "engine", left: 43.4, top: 79.6, width: 15.9, height: 8.2 },
  ],
  training_center: [
    { id: "pike_pole", left: 2.3, top: 3.8, width: 51.6, height: 28.9 },
    { id: "axe", left: 2.3, top: 33.1, width: 25.8, height: 15.7 },
    { id: "boardroom", left: 41.8, top: 32.9, width: 12.1, height: 11.8 },
    { id: "sim_lab", left: 2.3, top: 53.1, width: 14.3, height: 20.4 },
    { id: "halligan", left: 17.0, top: 53.1, width: 14.3, height: 19.0 },
  ],
  training_center_alt: [
    { id: "pike_pole", left: 48.3, top: 7.3, width: 39.6, height: 27.0 },
    { id: "axe", left: 48.3, top: 35.0, width: 19.7, height: 14.8 },
    { id: "doc", left: 25.5, top: 23.2, width: 22.3, height: 15.7 },
    { id: "ladder", left: 10.9, top: 30.4, width: 12.3, height: 8.4 },
    { id: "boardroom", left: 78.7, top: 34.7, width: 9.2, height: 11.1 },
    { id: "production", left: 17.1, top: 48.1, width: 6.0, height: 15.4 },
    { id: "sim_lab", left: 48.3, top: 53.7, width: 10.9, height: 19.2 },
    { id: "halligan", left: 59.4, top: 53.7, width: 11.2, height: 17.9 },
    { id: "engine", left: 29.1, top: 82.8, width: 10.7, height: 8.6 },
  ],
};

export function matchSiteMapHotspotId(roomName: string, outlookUpn?: string | null): string | null {
  const haystack = `${roomName} ${outlookUpn ?? ""}`.toLowerCase();
  for (const [id, fragments] of Object.entries(SITE_MAP_ROOM_MATCHERS)) {
    if (fragments.some((fragment) => haystack.includes(fragment))) return id;
  }
  return null;
}
