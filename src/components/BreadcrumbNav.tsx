"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  GraduationCap,
  Shield,
  ClipboardList,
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
} from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/Breadcrumb";

type Crumb = { label: string; href?: string; icon?: React.ReactNode };

export function BreadcrumbNav() {
  const pathname = usePathname();
  const paths = pathname.split("/").filter(Boolean);

  // Landing page and program learner trees use their own navigation.
  if (paths.length === 0) return null;

  const programsAuthoring =
    paths[0] === "programs" &&
    (paths[1] === "new" ||
      paths[1] === "manage" ||
      (paths.length >= 3 && paths[2] === "edit"));

  if (paths[0] === "programs" && paths.length > 1 && !programsAuthoring) {
    return null;
  }

  const breadcrumbs: Crumb[] = [{ label: "Dashboard", href: "/", icon: <Home className="h-4 w-4" /> }];

  if (programsAuthoring) {
    breadcrumbs.push({
      label: "Programs",
      href: "/programs",
      icon: <GraduationCap className="h-4 w-4" />,
    });
    if (paths[1] === "new") {
      breadcrumbs.push({ label: "New program" });
    } else if (paths[1] === "manage") {
      breadcrumbs.push({ label: "Manage" });
    } else if (paths[2] === "edit") {
      breadcrumbs.push({
        label: "Edit program",
        href: paths.length > 3 ? `/programs/${paths[1]}/edit` : undefined,
      });
      if (paths[3] === "modules" && paths[4]) {
        breadcrumbs.push({ label: "Edit module" });
      }
    }
  } else if (paths[0] === "shift-exchange") {
    breadcrumbs.push({
      label: "Shift Exchange",
      href: paths.length === 1 ? undefined : "/shift-exchange",
      icon: <ArrowLeftRight className="h-4 w-4" />,
    });
    if (paths[1] === "station" && paths[2]) {
      breadcrumbs.push({ label: `Station ${paths[2]}` });
    }
  } else if (paths[0] === "shift-plan") {
    breadcrumbs.push({
      label: "Shift Plan",
      href: paths.length === 1 ? undefined : "/shift-plan",
      icon: <CalendarDays className="h-4 w-4" />,
    });
    if (paths[1]) {
      breadcrumbs.push({ label: "Shift" });
    }
  } else if (paths[0] === "professional-services") {
    breadcrumbs.push({
      label: "Professional Services",
      href: paths.length === 1 ? undefined : "/professional-services",
      icon: <Handshake className="h-4 w-4" />,
    });
    if (paths[1]) {
      breadcrumbs.push({ label: "Provider" });
    }
  } else if (paths[0] === "assets") {
    breadcrumbs.push({
      label: "Assets",
      href: paths.length === 1 ? undefined : "/assets",
      icon: <Package className="h-4 w-4" />,
    });
    if (paths[1] === "ppe") {
      breadcrumbs.push({ label: "Equipment" });
    } else if (paths[1] === "apparatus") {
      breadcrumbs.push({ label: "Apparatus" });
    } else if (paths[1] === "maintenance") {
      breadcrumbs.push({ label: "Maintenance requests" });
    } else if (paths[1] === "new") {
      breadcrumbs.push({ label: "New" });
    } else if (paths[1]) {
      breadcrumbs.push({
        label: "Detail",
        href:
          paths[2] === "edit" || paths[2] === "maintenance" || paths[2] === "vehicle-check"
            ? `/assets/${paths[1]}`
            : undefined,
      });
      if (paths[2] === "edit") {
        breadcrumbs.push({ label: "Edit" });
      } else if (paths[2] === "maintenance") {
        breadcrumbs.push({ label: "Request maintenance" });
      }
    }
  } else if (paths[0] === "personnel") {
    breadcrumbs.push({
      label: "Personnel",
      href: paths.length === 1 ? undefined : "/personnel",
      icon: <Users className="h-4 w-4" />,
    });
    if (paths[1] === "new") {
      breadcrumbs.push({ label: "Invite" });
    } else if (paths[1] === "supervisor") {
      breadcrumbs.push({ label: "Supervisor dashboard" });
    } else if (paths[1] === "org-chart") {
      breadcrumbs.push({ label: "Org chart" });
    } else if (paths[1]) {
      breadcrumbs.push({
        label: "Detail",
        href: paths[2] === "edit" ? `/personnel/${paths[1]}` : undefined,
      });
      if (paths[2] === "edit") {
        breadcrumbs.push({ label: "Edit" });
      }
    }
  } else if (paths[0] === "fleet") {
    breadcrumbs.push({
      label: "Fleet",
      href: paths.length === 1 ? undefined : "/fleet",
      icon: <Wrench className="h-4 w-4" />,
    });
  } else if (paths[0] === "reports") {
    breadcrumbs.push({
      label: "Reports",
      href: paths.length === 1 ? undefined : "/reports",
      icon: <FileBarChart className="h-4 w-4" />,
    });
    if (paths[1] === "expiring-credentials") {
      breadcrumbs.push({ label: "Expiring credentials" });
    } else if (paths[1] === "certifications") {
      breadcrumbs.push({ label: "Certifications" });
    } else if (paths[1] === "fleet-status") {
      breadcrumbs.push({ label: "Fleet status" });
    } else if (paths[1] === "training-hours") {
      breadcrumbs.push({ label: "Total Training Hours" });
    } else if (paths[1] === "individual-training-hours") {
      breadcrumbs.push({ label: "Individual Training Hours" });
    } else if (paths[1] === "lms-progress") {
      breadcrumbs.push({ label: "LMS progress" });
    } else if (paths[1] === "ppe-due") {
      breadcrumbs.push({ label: "PPE due" });
    } else if (paths[1] === "pdip") {
      breadcrumbs.push({ label: "PDIP" });
    } else if (paths[1]) {
      breadcrumbs.push({
        label: paths[1]
          .split("-")
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(" "),
      });
    }
  } else if (paths[0] === "incidents") {
    breadcrumbs.push({
      label: "Incidents",
      href: paths.length === 1 ? undefined : "/incidents",
      icon: <Siren className="h-4 w-4" />,
    });
    if (paths[1] === "new") {
      breadcrumbs.push({ label: "New" });
    } else if (paths[1]) {
      breadcrumbs.push({ label: "Board" });
    }
  } else if (paths[0] === "approval-tracker") {
    breadcrumbs.push({
      label: "Policy Tracker",
      href: paths.length === 1 ? undefined : "/approval-tracker",
      icon: <ListChecks className="h-4 w-4" />,
    });
    if (paths[1] === "new") {
      breadcrumbs.push({ label: "New" });
    } else if (paths[1]) {
      breadcrumbs.push({ label: "Document" });
    }
  } else {
    paths.forEach((path, index) => {
      const currentPath = `/${paths.slice(0, index + 1).join("/")}`;
      const isLast = index === paths.length - 1;

      if (path === "dashboard") {
        breadcrumbs.push({
          label: "Programs",
          href: isLast ? undefined : "/programs",
          icon: <GraduationCap className="h-4 w-4" />,
        });
      } else if (path === "programs") {
        breadcrumbs.push({
          label: "Programs",
          href: isLast ? undefined : "/programs",
          icon: <GraduationCap className="h-4 w-4" />,
        });
      } else if (path === "admin") {
        breadcrumbs.push({
          label: "Admin",
          href: isLast ? undefined : "/admin",
          icon: <Shield className="h-4 w-4" />,
        });
      } else if (path === "clients") {
        breadcrumbs.push({
          label: "Clients",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "branding") {
        breadcrumbs.push({
          label: "Branding",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "platform-operators") {
        breadcrumbs.push({
          label: "Platform operators",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "ems-qi") {
        breadcrumbs.push({
          label: "EMS QI",
          href: isLast ? undefined : "/ems-qi",
          icon: <ClipboardList className="h-4 w-4" />,
        });
      } else if (path === "document-training") {
        breadcrumbs.push({
          label: "Training",
          href: isLast ? undefined : "/document-training",
          icon: <ClipboardPen className="h-4 w-4" />,
        });
      } else if (path === "upcoming" && paths[index - 1] === "document-training") {
        breadcrumbs.push({
          label: "Upcoming",
          href: isLast ? undefined : "/document-training/upcoming",
        });
      } else if (path === "requests" && paths[index - 1] === "document-training") {
        breadcrumbs.push({
          label: "Requests",
          href: isLast ? undefined : "/document-training/requests",
        });
      } else if (path === "upcoming-training-ops") {
        breadcrumbs.push({
          label: "Upcoming training Ops",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "new" && paths[index - 1] === "document-training") {
        breadcrumbs.push({
          label: "Log training",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "new" && paths[index - 1] === "upcoming") {
        breadcrumbs.push({
          label: "Advertise",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "new" && paths[index - 1] === "requests") {
        breadcrumbs.push({
          label: "Unlisted request",
          href: isLast ? undefined : currentPath,
        });
      } else if (
        paths[index - 1] === "document-training" &&
        /^[0-9a-f-]{36}$/i.test(path)
      ) {
        breadcrumbs.push({
          label: "Session",
          href: isLast ? undefined : currentPath,
        });
      } else if (
        paths[index - 1] === "upcoming" &&
        /^[0-9a-f-]{36}$/i.test(path)
      ) {
        breadcrumbs.push({
          label: "Opportunity",
          href: isLast ? undefined : currentPath,
        });
      } else if (
        paths[index - 1] === "requests" &&
        /^[0-9a-f-]{36}$/i.test(path)
      ) {
        breadcrumbs.push({
          label: "Request",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "edit" && paths[index - 2] === "document-training") {
        breadcrumbs.push({
          label: "Edit",
          href: isLast ? undefined : currentPath,
        });
      } else if (path === "edit" && paths[index - 2] === "upcoming") {
        breadcrumbs.push({
          label: "Edit",
          href: isLast ? undefined : currentPath,
        });
      } else if (!isLast || paths[index - 1] !== "programs") {
        breadcrumbs.push({
          label: path.charAt(0).toUpperCase() + path.slice(1),
          href: isLast ? undefined : currentPath,
        });
      }
    });
  }

  if (breadcrumbs.length <= 1) return null;

  return (
    <div className="border-b bg-muted/40">
      <div className="container mx-auto px-4 py-3">
        <Breadcrumb>
          <BreadcrumbList>
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <Fragment key={`${crumb.label}-${index}`}>
                  <BreadcrumbItem>
                    {isLast ? (
                      <BreadcrumbPage className="flex items-center gap-2">
                        {crumb.icon}
                        {crumb.label}
                      </BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink asChild>
                        <Link
                          href={crumb.href!}
                          className="flex items-center gap-2 hover:underline"
                          onClick={() => {
                            if (crumb.href !== "/personnel") return;
                            if (typeof window === "undefined") return;
                            if (window.location.hash) {
                              window.history.replaceState(
                                null,
                                "",
                                `${window.location.pathname}${window.location.search}`
                              );
                            }
                          }}
                        >
                          {crumb.icon}
                          {crumb.label}
                        </Link>
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!isLast ? <BreadcrumbSeparator /> : null}
                </Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </div>
  );
}
