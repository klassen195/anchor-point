export type RecognitionAwardSection =
  | "service"
  | "administrative"
  | "education"
  | "special_groups";

export type RecognitionAward = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  section: RecognitionAwardSection;
  sort_order: number;
  ribbon_src: string | null;
  is_active: boolean;
  notes: string;
};

export const RECOGNITION_AWARD_SELECT =
  "id, created_at, updated_at, name, section, sort_order, ribbon_src, is_active, notes";

export const recognitionSectionLabels: Record<RecognitionAwardSection, string> = {
  service: "Service",
  administrative: "Administrative",
  education: "Education",
  special_groups: "Special Groups",
};

export const recognitionAwardSections: RecognitionAwardSection[] = [
  "service",
  "administrative",
  "education",
  "special_groups",
];

export function isRecognitionAwardSection(value: string): value is RecognitionAwardSection {
  return (recognitionAwardSections as string[]).includes(value);
}

export function findRecognitionAward(
  catalog: readonly RecognitionAward[] | null | undefined,
  id: string | null | undefined
) {
  if (!id || !catalog?.length) return null;
  return catalog.find((row) => row.id === id) ?? null;
}

export function recognitionAwardsBySection(catalog: readonly RecognitionAward[]) {
  return recognitionAwardSections
    .map((section) => ({
      section,
      label: recognitionSectionLabels[section],
      awards: catalog.filter((a) => a.section === section && a.is_active),
    }))
    .filter((group) => group.awards.length > 0);
}
