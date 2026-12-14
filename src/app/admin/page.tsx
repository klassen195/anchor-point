import {
  BadgeCheck,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  Cross,
  HardHat,
  type LucideIcon,
  LayoutGrid,
  MapPin,
  Shield,
  ShieldCheck,
  Tag,
  Tags,
  Truck,
  Users,
  UsersRound,
  Layers,
  ListTree,
  ListChecks,
  Image,
  Award,
  Medal,
} from "lucide-react";
import Link from "next/link";
import { getAuthContext, requireAdmin } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

type AdminLink = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

type AdminGroup = {
  title: string;
  items: AdminLink[];
  tone?: "platform";
};

const ADMIN_GROUPS: AdminGroup[] = [
  {
    title: "Site",
    items: [
      {
        href: "/admin/modules",
        label: "Module order",
        description: "Drag to set main navigation order",
        icon: LayoutGrid,
      },
      {
        href: "/admin/branding",
        label: "Branding",
        description: "Department logo for reports and letterhead",
        icon: Image,
      },
      {
        href: "/admin/shift-schedule",
        label: "Shift schedule",
        description: "Duty rotation type and platoon naming",
        icon: CalendarClock,
      },
      {
        href: "/admin/ranks",
        label: "Ranks",
        description: "Personnel ranks, titles, and swing-up options",
        icon: Award,
      },
      {
        href: "/admin/awards",
        label: "Awards",
        description: "Recognition awards granted on personnel files",
        icon: Medal,
      },
    ],
  },
  {
    title: "People",
    items: [
      {
        href: "/personnel",
        label: "Personnel",
        description: "Directory, invites, and personnel files",
        icon: Users,
      },
      {
        href: "/admin/permissions",
        label: "Permissions",
        description: "Named levels and capability matrix",
        icon: Shield,
      },
      {
        href: "/admin/teams",
        label: "Teams",
        description: "Member teams for callouts and mission rosters",
        icon: UsersRound,
      },
      {
        href: "/admin/ems-levels",
        label: "EMS levels",
        description: "License levels held on personnel files",
        icon: Cross,
      },
      {
        href: "/admin/ems-clearance-levels",
        label: "EMS clearance",
        description: "Cleared-to-operate levels",
        icon: ShieldCheck,
      },
    ],
  },
  {
    title: "Training",
    items: [
      {
        href: "/admin/program-tags",
        label: "Program tags",
        description: "Catalog tags for training programs",
        icon: Tag,
      },
      {
        href: "/admin/training-categories",
        label: "Categories",
        description: "Document training categories",
        icon: Tags,
      },
      {
        href: "/admin/qualifications",
        label: "Qualifications",
        description: "Qualifications granted by training",
        icon: BadgeCheck,
      },
      {
        href: "/admin/taskbooks",
        label: "Taskbooks",
        description: "Available taskbooks and prerequisites",
        icon: BookOpen,
      },
      {
        href: "/admin/upcoming-training-ops",
        label: "Upcoming training Ops",
        description: "Ops Team for attendance request approvals",
        icon: ClipboardCheck,
      },
      {
        href: "/admin/approval-tracker",
        label: "Policy Tracker",
        description: "Special Projects, committees, and later-stage owners",
        icon: ListChecks,
      },
    ],
  },
  {
    title: "Assets",
    items: [
      {
        href: "/admin/locations",
        label: "Locations",
        description: "Stations and other sites",
        icon: MapPin,
      },
      {
        href: "/admin/equipment-categories",
        label: "Equipment categories",
        description: "Inventory category list",
        icon: Layers,
      },
      {
        href: "/admin/equipment-subcategories",
        label: "Equipment subcategories",
        description: "Subcategories under each category",
        icon: ListTree,
      },
      {
        href: "/admin/vehicle-checks",
        label: "Vehicle checks",
        description: "Apparatus checklist templates",
        icon: ClipboardCheck,
      },
      {
        href: "/assets/apparatus/import",
        label: "Import vehicles",
        description: "Bulk create or update apparatus from CSV",
        icon: Truck,
      },
      {
        href: "/assets/ppe/import",
        label: "Import inventory",
        description: "Bulk create or update equipment from CSV",
        icon: HardHat,
      },
    ],
  },
];

export default async function AdminPage() {
  await requireAdmin();
  const ctx = await getAuthContext();
  const isPlatformAdmin = ctx.kind === "authenticated" && ctx.isPlatformAdmin;

  const groups: AdminGroup[] = isPlatformAdmin
    ? [
        {
          title: "Platform",
          tone: "platform",
          items: [
            {
              href: "/admin/clients",
              label: "Clients",
              description: "Client ID codes and tenant silos",
              icon: Building2,
            },
            {
              href: "/admin/platform-operators",
              label: "Platform operators",
              description: "Grant a few people access to every department",
              icon: Shield,
            },
          ],
        },
        ...ADMIN_GROUPS,
      ]
    : ADMIN_GROUPS;

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <div className="mb-8">
        <div className="mb-2 flex items-center gap-3">
          <Shield className="h-8 w-8 text-primary" />
          <h1 className="text-4xl font-bold">Admin</h1>
        </div>
        <p className="text-lg text-muted-foreground">
          Department settings, catalogs, and access.
        </p>
      </div>

      <div className="space-y-6">
        {groups.map((group) => {
          const isPlatform = group.tone === "platform";
          return (
            <Card
              key={group.title}
              className={cn(isPlatform && "border-amber-500/40 bg-amber-500/10")}
            >
              <CardHeader className="pb-3">
                <CardTitle
                  className={cn(
                    "text-base font-semibold tracking-tight",
                    isPlatform ? "text-amber-400" : "text-muted-foreground"
                  )}
                >
                  {group.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <ul
                  className={cn(
                    "divide-y",
                    isPlatform ? "divide-amber-500/20" : "divide-border"
                  )}
                >
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={cn(
                            "flex items-center gap-3 px-6 py-3 transition-colors focus-visible:outline-none",
                            isPlatform
                              ? "hover:bg-amber-500/15 focus-visible:bg-amber-500/15"
                              : "hover:bg-muted/50 focus-visible:bg-muted/50"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border",
                              isPlatform
                                ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                                : "bg-background text-muted-foreground"
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium">{item.label}</span>
                            <span className="block truncate text-sm text-muted-foreground">
                              {item.description}
                            </span>
                          </span>
                          <ChevronRight
                            className={cn(
                              "h-4 w-4 shrink-0",
                              isPlatform ? "text-amber-400/70" : "text-muted-foreground"
                            )}
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
