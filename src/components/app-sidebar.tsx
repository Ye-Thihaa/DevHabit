import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { useAuthActions } from "@/lib/auth-hooks";
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  RefreshCw,
  Settings,
  Terminal,
  UserRound,
  Users,
  ChevronDown,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { SidebarUserSkeleton } from "@/components/dashboard/skeletons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";

// Home is the simple entry point. Existing dashboard views keep their
// ?view= URLs under Advanced analysis, so bookmarks and Back still work.
export type DashboardView = "home" | "overview" | "profile" | "analytics" | "sync";

type NavItem = {
  label: string;
  icon: LucideIcon;
  to: "/dashboard" | "/log" | "/settings" | "/about" | "/team" | "/analytics/code-city";
  view?: DashboardView;
};

const SECTIONS: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Workspace",
    items: [
      { label: "Home", icon: LayoutDashboard, to: "/dashboard", view: "home" },
      { label: "Team", icon: Users, to: "/team" },
    ],
  },
  {
    heading: "Advanced analysis",
    items: [
      { label: "Personal overview", icon: Activity, to: "/dashboard", view: "overview" },
      { label: "Developer profile", icon: UserRound, to: "/dashboard", view: "profile" },
      { label: "Analytics", icon: BarChart3, to: "/dashboard", view: "analytics" },
      { label: "Code City", icon: Building2, to: "/analytics/code-city" },
      { label: "Sync", icon: RefreshCw, to: "/dashboard", view: "sync" },
      { label: "Daily log", icon: PenLine, to: "/log" },
      { label: "What's measured", icon: BookOpen, to: "/about" },
    ],
  },
  {
    heading: "Preferences",
    items: [{ label: "Settings", icon: Settings, to: "/settings" }],
  },
];

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

type AppSidebarProps = {
  /** Which dashboard view is showing, when the dashboard is the active route. */
  activeView?: DashboardView | undefined;
  /** Closes the mobile sheet after a tap; unused on the desktop rail. */
  onNavigate?: (() => void) | undefined;
  /** Icon-only rail. Never set inside the mobile sheet, which has the room. */
  collapsed?: boolean | undefined;
  onToggleCollapse?: (() => void) | undefined;
};

export function AppSidebar({
  activeView,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: AppSidebarProps) {
  const navigate = useNavigate();
  const { signOut } = useAuthActions();
  const user = useQuery(api.users.getCurrentUser);
  const [advancedOpen, setAdvancedOpen] = useState(
    activeView !== undefined && activeView !== "home",
  );
  useEffect(() => {
    if (activeView && activeView !== "home") setAdvancedOpen(true);
  }, [activeView]);

  const displayName = user?.name ?? user?.githubUsername ?? "Signed in";

  return (
    <div className={cn("flex h-full min-h-0 flex-col gap-6 p-4", collapsed && "items-center px-2")}>
      <div className={cn("flex items-center gap-2", collapsed ? "flex-col" : "w-full")}>
        <Link
          to="/"
          className="flex min-w-0 flex-1 items-center gap-2.5 px-1 pt-1"
          onClick={onNavigate}
          title={collapsed ? "devhabit" : undefined}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Terminal className="size-4" />
          </span>
          {!collapsed && (
            <span className="truncate text-[15px] font-semibold tracking-tight">devhabit</span>
          )}
        </Link>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-[color,background-color,transform] duration-150 ease-out hover:bg-accent hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        )}
      </div>

      <nav
        aria-label="Main navigation"
        className="min-h-0 w-full flex-1 space-y-6 overflow-y-auto overflow-x-hidden pr-1"
      >
        {SECTIONS.map((section) => (
          <div key={section.heading} className="space-y-1">
            {collapsed ? (
              // The heading text has nowhere to go at 72px, but the grouping
              // still needs to read as a grouping — hence a rule instead.
              <div aria-hidden className="mx-auto mb-2 h-px w-6 bg-border" />
            ) : section.heading === "Advanced analysis" ? (
              <button
                type="button"
                className="mb-1 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-sm font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                aria-expanded={advancedOpen}
                aria-controls="advanced-navigation"
                onClick={() => setAdvancedOpen((open) => !open)}
              >
                Advanced analysis
                <ChevronDown
                  aria-hidden
                  className={cn("size-4 shrink-0", advancedOpen && "rotate-180")}
                />
              </button>
            ) : (
              <p className="px-2 pb-2 text-sm font-medium tracking-wide text-muted-foreground uppercase">
                {section.heading}
              </p>
            )}
            <div
              id={section.heading === "Advanced analysis" ? "advanced-navigation" : undefined}
              hidden={section.heading === "Advanced analysis" && !collapsed && !advancedOpen}
              className="space-y-1"
            >
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    aria-label={item.label}
                    to={item.to}
                    // A view-less item (Daily log, Settings) leans on the
                    // router's own active matching; the dashboard trio has to
                    // compare ?view= itself, since all three share one route.
                    {...(item.view ? { search: { view: item.view } } : {})}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 whitespace-nowrap rounded-lg px-2 py-2 text-sm transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-ring",
                      "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                      collapsed && "justify-center px-0",
                      item.view &&
                        activeView === item.view &&
                        "bg-accent font-medium text-accent-foreground",
                    )}
                    {...(item.view
                      ? {}
                      : {
                          activeProps: {
                            className: "bg-accent font-medium text-accent-foreground",
                          },
                        })}
                  >
                    <Icon className="size-4 shrink-0" />
                    {!collapsed && item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div
        className={cn("w-full", !collapsed && "rounded-xl border border-border bg-muted/30 p-3")}
      >
        {user === undefined ? (
          <SidebarUserSkeleton collapsed={collapsed} />
        ) : (
          <div
            className={cn(
              "animate-content-in flex items-center gap-2.5",
              collapsed && "flex-col gap-2",
            )}
          >
            <Avatar className="size-8 shrink-0" title={collapsed ? displayName : undefined}>
              {user?.image && <AvatarImage src={user.image} alt={displayName} />}
              <AvatarFallback className="bg-secondary text-xs font-medium">
                {initialsOf(displayName) || "?"}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{displayName}</p>
                {user?.githubUsername && (
                  <p className="truncate text-sm text-muted-foreground">@{user.githubUsername}</p>
                )}
              </div>
            )}
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => {
                void signOut().then(() => navigate({ to: "/login" }));
              }}
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-[color,background-color,transform] duration-150 ease-out hover:bg-accent hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        )}
      </div>

      {!collapsed && (
        <p className="flex items-center gap-1.5 px-2 pb-1 text-sm text-muted-foreground">
          <Activity className="size-3" />
          tracking since day one
        </p>
      )}
    </div>
  );
}
