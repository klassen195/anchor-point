"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Shield,
  ShieldOff,
  LogOut,
  Menu,
  UserRound,
  Lightbulb,
  Users,
  MoreHorizontal,
  SlidersHorizontal,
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
import type { ClientModuleKey } from "@/lib/client-modules";
import {
  navigableEnabledModuleKeys,
  resolveNavModulePins,
} from "@/lib/nav-preferences";
import { MODULE_NAV } from "@/components/nav-module-defs";
import { CustomizeNavModulesSheet } from "@/components/CustomizeNavModules";
import { Button } from "@/components/ui/Button";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import {
  PersonSwitcher,
  type PersonSwitcherOption,
} from "@/components/PersonSwitcher";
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

type NavItem = { href: string; label: string; icon: LucideIcon; key?: ClientModuleKey };

function itemsForKeys(keys: ClientModuleKey[]): NavItem[] {
  return keys.flatMap((key) => {
    const def = MODULE_NAV[key];
    if (!def) return [];
    return [{ href: def.href, label: def.label, icon: def.icon, key }];
  });
}

function NavTile({
  item,
  active,
  onNavigate,
  size = "desktop",
  badgeCount = 0,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  size?: "desktop" | "mobile";
  badgeCount?: number;
}) {
  const isMobile = size === "mobile";
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className={cn(
        "flex flex-col items-center gap-1 rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
        isMobile
          ? "gap-2 px-2 py-3"
          : "w-14 shrink-0 px-0.5 py-1.5 xl:w-16 xl:px-1",
        active && "bg-accent text-accent-foreground",
        badgeCount > 0 && !active && "text-red-700"
      )}
    >
      <span
        className={cn(
          "relative flex shrink-0 items-center justify-center rounded-md border bg-background",
          isMobile ? "h-11 w-11" : "h-9 w-9",
          active && "border-primary bg-primary text-primary-foreground",
          badgeCount > 0 && !active && "border-red-600 bg-red-50 text-red-700"
        )}
      >
        <item.icon className={isMobile ? "h-5 w-5" : "h-4 w-4"} />
        {badgeCount > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white">
            {badgeCount > 9 ? "9+" : badgeCount}
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          "flex items-start justify-center text-center font-medium leading-tight",
          isMobile
            ? "min-h-[2.5rem] text-xs"
            : "min-h-[2rem] text-[10px]"
        )}
      >
        {item.label}
      </span>
    </Link>
  );
}

export function MainNav({
  profile,
  mustChangePassword = false,
  showAdmin = false,
  moduleOrder = [],
  enabledModules = {},
  pinnedModuleKeys = null,
  actingClientId = null,
  actingClients = [],
  viewAsPeople = [],
  viewAsProfileId = null,
  viewAsLabel = null,
  departmentLogoUrl = null,
  pendingCalloutCount = 0,
  canTogglePlatformMode = false,
  isPlatformMode = false,
}: {
  profile: Profile | null;
  mustChangePassword?: boolean;
  showAdmin?: boolean;
  moduleOrder?: ClientModuleKey[];
  enabledModules?: Partial<Record<ClientModuleKey, boolean>>;
  pinnedModuleKeys?: ClientModuleKey[] | null;
  actingClientId?: string | null;
  actingClients?: Pick<Client, "id" | "code" | "name" | "is_active">[];
  viewAsPeople?: PersonSwitcherOption[];
  viewAsProfileId?: string | null;
  viewAsLabel?: string | null;
  departmentLogoUrl?: string | null;
  pendingCalloutCount?: number;
  canTogglePlatformMode?: boolean;
  isPlatformMode?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const displayName = profile?.display_name ?? profile?.email ?? "Member";
  const initials = displayName.charAt(0).toUpperCase();
  const accessLabel = viewAsLabel
    ? `Viewing as ${viewAsLabel}`
    : isPlatformMode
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

  const canCustomize = Boolean(profile && !mustChangePassword);
  const { pinned, overflow } =
    profile && !mustChangePassword
      ? resolveNavModulePins({
          savedPins: pinnedModuleKeys,
          moduleOrder,
          enabledModules,
        })
      : { pinned: [], overflow: [] };

  const availableKeys = navigableEnabledModuleKeys({ moduleOrder, enabledModules });
  const dashboardItem: NavItem = {
    href: "/",
    label: "Dashboard",
    icon: LayoutDashboard,
  };
  const adminItem: NavItem | null = showAdmin
    ? { href: "/admin", label: "Admin", icon: Shield }
    : null;

  const primaryItems: NavItem[] =
    profile && !mustChangePassword
      ? [dashboardItem, ...itemsForKeys(pinned)]
      : [];
  const overflowItems = itemsForKeys(overflow);
  const mobileItems: NavItem[] =
    profile && !mustChangePassword
      ? [
          dashboardItem,
          ...itemsForKeys(pinned),
          ...itemsForKeys(overflow),
          ...(adminItem ? [adminItem] : []),
        ]
      : [];

  const showMore = canCustomize && (overflowItems.length > 0 || availableKeys.length > 0);
  const moreActive = overflowItems.some((item) => isActive(item.href));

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

        <div className="hidden min-w-0 flex-1 justify-center lg:flex">
          <div className="flex max-w-full items-start justify-center">
            {primaryItems.map((item) => (
              <NavTile
                key={item.href}
                item={item}
                active={isActive(item.href)}
                badgeCount={item.key === "access_callouts" ? pendingCalloutCount : 0}
              />
            ))}
            {showMore ? (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      "flex w-14 shrink-0 flex-col items-center gap-1 rounded-md px-0.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground xl:w-16 xl:px-1",
                      moreActive && "bg-accent text-accent-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-background",
                        moreActive && "border-primary bg-primary text-primary-foreground"
                      )}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </span>
                    <span className="flex min-h-[2rem] items-start justify-center text-center text-[10px] font-medium leading-tight">
                      More
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuInlineContent className="w-56" align="center" sideOffset={8}>
                  <DropdownMenuLabel>More modules</DropdownMenuLabel>
                  {overflowItems.length === 0 ? (
                    <p className="px-2 py-1.5 text-xs text-muted-foreground">
                      All modules are pinned to the bar.
                    </p>
                  ) : (
                    overflowItems.map((item) => (
                      <DropdownMenuItem key={item.href} asChild>
                        <Link href={item.href}>
                          <item.icon className="mr-2 h-4 w-4" />
                          {item.label}
                          {item.key === "access_callouts" && pendingCalloutCount > 0 ? (
                            <span className="ml-auto rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {pendingCalloutCount > 9 ? "9+" : pendingCalloutCount}
                            </span>
                          ) : null}
                        </Link>
                      </DropdownMenuItem>
                    ))
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      setCustomizeOpen(true);
                    }}
                  >
                    <SlidersHorizontal className="mr-2 h-4 w-4" />
                    Customize modules
                  </DropdownMenuItem>
                </DropdownMenuInlineContent>
              </DropdownMenu>
            ) : null}
            {adminItem ? (
              <NavTile item={adminItem} active={isActive(adminItem.href)} />
            ) : null}
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          {showDepartmentSwitcher && actingClientId ? (
            <>
              <DepartmentSwitcher
                clients={actingClients}
                actingClientId={actingClientId}
                className="h-10 w-28 py-1 text-xs xl:w-[11.5rem]"
              />
              <PersonSwitcher
                people={viewAsPeople}
                viewAsProfileId={viewAsProfileId}
                className="h-10 w-36 py-1 text-xs xl:w-[14rem]"
              />
            </>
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
              <Button variant="ghost" size="icon" className="relative rounded-md">
                <Menu className="h-6 w-6" />
                {pendingCalloutCount > 0 ? (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white">
                    {pendingCalloutCount > 9 ? "9+" : pendingCalloutCount}
                  </span>
                ) : null}
                <span className="sr-only">
                  Toggle menu
                  {pendingCalloutCount > 0
                    ? `, ${pendingCalloutCount} callout${pendingCalloutCount === 1 ? "" : "s"} need a response`
                    : ""}
                </span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="flex flex-col overflow-hidden p-0">
              <SheetHeader className="shrink-0 border-b px-6 py-4 pr-12 text-left">
                <SheetTitle>Navigation</SheetTitle>
                <SheetDescription>TrainingLMS menu</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                <div className="grid grid-cols-3 items-start gap-3 px-1">
                  {mobileItems.map((item) => (
                    <NavTile
                      key={item.href}
                      item={item}
                      size="mobile"
                      active={isActive(item.href)}
                      badgeCount={item.key === "access_callouts" ? pendingCalloutCount : 0}
                      onNavigate={() => setMobileOpen(false)}
                    />
                  ))}
                  {profile && !mustChangePassword ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileOpen(false);
                          setCustomizeOpen(true);
                        }}
                        className="flex flex-col items-center gap-2 rounded-md px-2 py-3 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-background">
                          <SlidersHorizontal className="h-5 w-5" />
                        </span>
                        <span className="flex min-h-[2.5rem] items-start justify-center text-center text-xs font-medium leading-tight">
                          Customize
                        </span>
                      </button>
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
                {showDepartmentSwitcher && actingClientId ? (
                  <div className="mt-6 space-y-3 border-t px-1 pt-4">
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">Department</p>
                      <DepartmentSwitcher
                        clients={actingClients}
                        actingClientId={actingClientId}
                        className="h-10 text-xs"
                      />
                    </div>
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">View as</p>
                      <PersonSwitcher
                        people={viewAsPeople}
                        viewAsProfileId={viewAsProfileId}
                        className="h-10 text-xs"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
              {profile ? (
                <div className="shrink-0 space-y-3 border-t bg-background px-6 py-4">
                  <div className="flex items-center gap-3 px-1">
                    <Avatar className="h-10 w-10 rounded-md">
                      <AvatarFallback className="rounded-md">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium">{displayName}</span>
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
                    {pending ? "Signing out..." : "Sign out"}
                  </Button>
                </div>
              ) : (
                <div className="shrink-0 border-t px-6 py-4">
                  <Button asChild className="w-full">
                    <Link href="/login" onClick={() => setMobileOpen(false)}>
                      Sign in
                    </Link>
                  </Button>
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {canCustomize ? (
        <CustomizeNavModulesSheet
          open={customizeOpen}
          onOpenChange={setCustomizeOpen}
          availableKeys={availableKeys}
          initialPinnedKeys={pinned}
        />
      ) : null}
    </nav>
  );
}
