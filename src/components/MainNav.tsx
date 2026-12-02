"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  GraduationCap,
  Shield,
  ShieldOff,
  LogOut,
  Menu,
  BookOpen,
  UserRound,
  ArrowLeftRight,
  CalendarDays,
  Package,
  ClipboardPen,
  Users,
  Siren,
  Lightbulb,
  Wrench,
  ListChecks,
  Handshake,
  FileBarChart,
  Monitor,
  ScanBarcode,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "@/app/actions";
import {
  enterPlatformMode,
  exitPlatformMode,
} from "@/app/admin/platform-operators/actions";
import { cn } from "@/lib/cn";
import type { Profile } from "@/lib/training-lms-types";
import type { Client } from "@/lib/clients";
import {
  CLIENT_MODULES,
  type ClientModuleKey,
} from "@/lib/client-modules";
import { Button } from "@/components/ui/Button";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Avatar, AvatarFallback } from "@/components/ui/Avatar";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuInlineContent,
} from "@/components/ui/DropdownMenu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/Sheet";

const MODULE_NAV: Partial<
  Record<ClientModuleKey, { href: string; label: string; icon: LucideIcon }>
> = {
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
  author_training: { href: "/instructor", label: "Instructor", icon: BookOpen },
  access_reports: { href: "/reports", label: "Reports", icon: FileBarChart },
  access_signage: { href: "/signage", label: "Signage", icon: Monitor },
  access_station_supplies: {
    href: "/station-supplies",
    label: "Station Supplies",
    icon: ScanBarcode,
  },
};

function authNavItemsFor(options: {
  moduleOrder: ClientModuleKey[];
  enabledModules: Partial<Record<ClientModuleKey, boolean>>;
}) {
  const order =
    options.moduleOrder.length > 0
      ? options.moduleOrder
      : ([...CLIENT_MODULES] as ClientModuleKey[]);

  return order.flatMap((key) => {
    if (!options.enabledModules[key]) return [];
    const def = MODULE_NAV[key];
    if (!def) return [];
    return [{ href: def.href, label: def.label, icon: def.icon }];
  });
}

export function MainNav({
  profile,
  mustChangePassword = false,
  showAdmin = false,
  moduleOrder = [],
  enabledModules = {},
  actingClientId = null,
  actingClients = [],
  departmentLogoUrl = null,
  canTogglePlatformMode = false,
  isPlatformMode = false,
}: {
  profile: Profile | null;
  mustChangePassword?: boolean;
  showAdmin?: boolean;
  moduleOrder?: ClientModuleKey[];
  enabledModules?: Partial<Record<ClientModuleKey, boolean>>;
  actingClientId?: string | null;
  actingClients?: Pick<Client, "id" | "code" | "name" | "is_active">[];
  departmentLogoUrl?: string | null;
  canTogglePlatformMode?: boolean;
  isPlatformMode?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const displayName = profile?.display_name ?? profile?.email ?? "Member";
  const initials = displayName.charAt(0).toUpperCase();
  const accessLabel = isPlatformMode
    ? "Platform"
    : profile?.is_admin
      ? "Admin"
      : null;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  function handleSignOut() {
    startTransition(async () => {
      await signOut();
      router.push("/");
    });
  }

  function handleTogglePlatformMode() {
    startTransition(async () => {
      if (isPlatformMode) {
        await exitPlatformMode();
      } else {
        await enterPlatformMode();
      }
      router.refresh();
    });
  }

  const loggedInNavItems = mustChangePassword
    ? []
    : [
        ...(profile
          ? [
              { href: "/", label: "Dashboard", icon: LayoutDashboard },
              ...authNavItemsFor({ moduleOrder, enabledModules }),
            ]
          : []),
        ...(showAdmin ? [{ href: "/admin", label: "Admin", icon: Shield }] : []),
      ];

  const allNavItems = profile ? loggedInNavItems : [];

  const showDepartmentSwitcher = Boolean(
    profile && !mustChangePassword && isPlatformMode && actingClientId && actingClients.length > 0
  );

  return (
    <nav className="relative z-[100] w-full overflow-visible border-b bg-background">
      <div className="container mx-auto flex h-20 items-center gap-2 px-4">
        <Link
          href={mustChangePassword ? "/account/change-password" : "/"}
          className="flex shrink-0 items-center gap-3 hover:opacity-80 transition-opacity"
        >
          {departmentLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed Supabase storage URL
            <img
              src={departmentLogoUrl}
              alt="Department logo"
              className="h-10 w-10 rounded-md object-contain"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
              FD
            </div>
          )}
          <span className="hidden xl:inline text-xl font-bold">Anchor Point</span>
        </Link>

        <div className="hidden min-w-0 flex-1 justify-center overflow-x-auto [scrollbar-width:none] lg:flex [&::-webkit-scrollbar]:hidden">
          <div className="flex max-w-full items-start justify-center">
            {allNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex w-14 shrink-0 flex-col items-center gap-1 rounded-md px-0.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground xl:w-16 xl:px-1",
                  isActive(item.href) && "bg-accent text-accent-foreground"
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-background",
                    isActive(item.href) && "border-primary bg-primary text-primary-foreground"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="flex min-h-[2rem] items-start justify-center text-center text-[10px] font-medium leading-tight">
                  {item.label}
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          {showDepartmentSwitcher && actingClientId ? (
            <DepartmentSwitcher
              clients={actingClients}
              actingClientId={actingClientId}
              className="h-10 w-28 py-1 text-xs xl:w-[11.5rem]"
            />
          ) : null}
          {profile ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-10 w-10 rounded-md">
                  <Avatar className="h-10 w-10 rounded-md">
                    <AvatarFallback className="rounded-md">{initials}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuInlineContent className="w-56" align="end" sideOffset={8}>
                <DropdownMenuLabel>
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{displayName}</p>
                    {profile.email ? (
                      <p className="text-xs leading-none text-muted-foreground">{profile.email}</p>
                    ) : null}
                    {accessLabel ? (
                      <p className="text-xs leading-none text-muted-foreground">{accessLabel}</p>
                    ) : null}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {mustChangePassword ? null : (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href="/account">
                        <UserRound className="mr-2 h-4 w-4" />
                        Account
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/ideas">
                        <Lightbulb className="mr-2 h-4 w-4" />
                        Ideas
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/personnel">
                        <Users className="mr-2 h-4 w-4" />
                        Personnel
                      </Link>
                    </DropdownMenuItem>
                    {canTogglePlatformMode ? (
                      <DropdownMenuItem disabled={pending} onSelect={handleTogglePlatformMode}>
                        {isPlatformMode ? (
                          <>
                            <ShieldOff className="mr-2 h-4 w-4" />
                            {pending ? "Exiting..." : "Exit platform mode"}
                          </>
                        ) : (
                          <>
                            <Shield className="mr-2 h-4 w-4" />
                            {pending ? "Entering..." : "Enter platform mode"}
                          </>
                        )}
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem disabled={pending} onSelect={handleSignOut}>
                  <LogOut className="mr-2 h-4 w-4" />
                  {pending ? "Signing out..." : "Sign out"}
                </DropdownMenuItem>
              </DropdownMenuInlineContent>
            </DropdownMenu>
          ) : (
            <Button asChild>
              <Link href="/login">Sign in</Link>
            </Button>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2 lg:hidden">
          {profile ? (
            <Avatar className="h-8 w-8 rounded-md">
              <AvatarFallback className="rounded-md">{initials}</AvatarFallback>
            </Avatar>
          ) : null}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-md">
                <Menu className="h-6 w-6" />
                <span className="sr-only">Toggle menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>Navigation</SheetTitle>
                <SheetDescription>TrainingLMS menu</SheetDescription>
              </SheetHeader>
              <div className="mt-8 grid grid-cols-3 items-start gap-3 px-1">
                {allNavItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-md px-2 py-3 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
                      isActive(item.href) && "bg-accent text-accent-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-background",
                        isActive(item.href) && "border-primary bg-primary text-primary-foreground"
                      )}
                    >
                      <item.icon className="h-5 w-5" />
                    </span>
                    <span className="flex min-h-[2.5rem] items-start justify-center text-center text-xs font-medium leading-tight">
                      {item.label}
                    </span>
                  </Link>
                ))}
                {profile && !mustChangePassword ? (
                  <>
                    <Link
                      href="/account"
                      onClick={() => setMobileOpen(false)}
                      className="flex flex-col items-center gap-2 rounded-md px-2 py-3 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-background">
                        <UserRound className="h-5 w-5" />
                      </span>
                      <span className="flex min-h-[2.5rem] items-start justify-center text-center text-xs font-medium leading-tight">
                        Account
                      </span>
                    </Link>
                    <Link
                      href="/ideas"
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex flex-col items-center gap-2 rounded-md px-2 py-3 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
                        isActive("/ideas") && "bg-accent text-accent-foreground"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-background",
                          isActive("/ideas") && "border-primary bg-primary text-primary-foreground"
                        )}
                      >
                        <Lightbulb className="h-5 w-5" />
                      </span>
                      <span className="flex min-h-[2.5rem] items-start justify-center text-center text-xs font-medium leading-tight">
                        Ideas
                      </span>
                    </Link>
                  </>
                ) : null}
              </div>
              {profile ? (
                <div className="mt-6 space-y-3 border-t pt-4">
                  {showDepartmentSwitcher && actingClientId ? (
                    <div className="px-1">
                      <p className="mb-1 text-xs text-muted-foreground">Department</p>
                      <DepartmentSwitcher
                        clients={actingClients}
                        actingClientId={actingClientId}
                        className="h-10 text-xs"
                      />
                    </div>
                  ) : null}
                  <div className="flex items-center gap-3 px-1">
                    <Avatar className="h-10 w-10 rounded-md">
                      <AvatarFallback className="rounded-md">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{displayName}</span>
                      {accessLabel ? (
                        <span className="text-xs text-muted-foreground">{accessLabel}</span>
                      ) : null}
                    </div>
                  </div>
                  {canTogglePlatformMode && !mustChangePassword ? (
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={pending}
                      onClick={handleTogglePlatformMode}
                    >
                      {isPlatformMode ? (
                        <>
                          <ShieldOff className="mr-2 h-4 w-4" />
                          {pending ? "Exiting..." : "Exit platform mode"}
                        </>
                      ) : (
                        <>
                          <Shield className="mr-2 h-4 w-4" />
                          {pending ? "Entering..." : "Enter platform mode"}
                        </>
                      )}
                    </Button>
                  ) : null}
                  <Button variant="outline" className="w-full" disabled={pending} onClick={handleSignOut}>
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </Button>
                </div>
              ) : (
                <Button asChild className="mt-6 w-full">
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    Sign in
                  </Link>
                </Button>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
}
