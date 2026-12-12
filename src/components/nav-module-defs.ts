import {
  GraduationCap,
  ArrowLeftRight,
  CalendarDays,
  Package,
  ClipboardPen,
  Users,
  Siren,
  Wrench,
  ListChecks,
  Handshake,
  FileBarChart,
  Monitor,
  ScanBarcode,
  Megaphone,
  type LucideIcon,
} from "lucide-react";
import type { ClientModuleKey } from "@/lib/client-modules";

export type NavModuleDef = {
  href: string;
  label: string;
  icon: LucideIcon;
};

/** Nav entries for client modules. `author_training` stays a capability/module toggle but has no separate nav item — authoring lives under Programs. */
export const MODULE_NAV: Partial<Record<ClientModuleKey, NavModuleDef>> = {
  access_shift_exchange: { href: "/shift-exchange", label: "Shift Exchange", icon: ArrowLeftRight },
  access_shift_plan: { href: "/shift-plan", label: "Shift Plan", icon: CalendarDays },
  access_professional_services: {
    href: "/professional-services",
    label: "Services",
    icon: Handshake,
  },
  access_programs: { href: "/programs", label: "Programs", icon: GraduationCap },
  access_assets: { href: "/assets", label: "Assets", icon: Package },
  view_fleet: { href: "/fleet", label: "Fleet", icon: Wrench },
  manage_incidents: { href: "/incidents", label: "Incidents", icon: Siren },
  access_personnel: { href: "/personnel", label: "Personnel", icon: Users },
  document_training: { href: "/document-training", label: "Training", icon: ClipboardPen },
  approval_tracker: { href: "/approval-tracker", label: "Policy Tracker", icon: ListChecks },
  access_reports: { href: "/reports", label: "Reports", icon: FileBarChart },
  access_signage: { href: "/signage", label: "Signage", icon: Monitor },
  access_station_supplies: {
    href: "/station-supplies",
    label: "Station Supplies",
    icon: ScanBarcode,
  },
  access_callouts: { href: "/callouts", label: "Callouts", icon: Megaphone },
};
