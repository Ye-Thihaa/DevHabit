import { Menu } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { AppSidebar, type DashboardView } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// One layout for every signed-in page: a fixed sidebar rail on desktop, the
// same nav in a sheet on mobile, and a sticky header that carries the page
// title so each route stops repeating its own <h1> block.

type AppShellProps = {
  title: string;
  description?: string | undefined;
  /** Highlights the matching sidebar entry when this is the dashboard. */
  activeView?: DashboardView | undefined;
  /** Right-hand slot in the header, e.g. a range picker. */
  actions?: ReactNode;
  children: ReactNode;
};

const COLLAPSE_KEY = "devhabit:sidebar-collapsed";

export function AppShell({ title, description, activeView, actions, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  // Starts expanded on both server and client, then reads the saved choice
  // after mount — reading localStorage in the initializer would render a
  // different tree than the server sent and break hydration.
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1366px)");
    const sync = () => {
      try {
        const saved = window.localStorage.getItem(COLLAPSE_KEY);
        setCollapsed(saved === null ? media.matches : saved === "1");
      } catch {
        setCollapsed(media.matches);
      }
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        // The rail still works when browser storage is unavailable.
      }
      return next;
    });
  };

  return (
    <div
      className={cn(
        "app-shell h-dvh min-h-0 min-w-0 overflow-hidden lg:grid lg:transition-[grid-template-columns] lg:duration-200 lg:ease-out motion-reduce:transition-none",
        collapsed ? "lg:grid-cols-[72px_minmax(0,1fr)]" : "lg:grid-cols-[248px_minmax(0,1fr)]",
      )}
    >
      <aside className="z-20 hidden h-full min-h-0 overflow-hidden border-r border-border bg-card/40 lg:block">
        <AppSidebar
          activeView={activeView}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapsed}
        />
      </aside>

      <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
        <header className="z-30 shrink-0 border-b border-border bg-background">
          <div className="app-header-row flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[264px] p-0">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <AppSidebar activeView={activeView} onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <h1 className="min-w-0 flex-1 truncate text-base font-semibold sm:text-lg">{title}</h1>

            <div className="app-header-actions flex flex-wrap items-center gap-2">
              {actions}
              <ThemeToggle />
            </div>
          </div>
        </header>

        <div className="app-content-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
          <main className="app-main mx-auto min-w-0 w-full max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
            {description && (
              <p className="mb-6 max-w-3xl text-sm text-muted-foreground">{description}</p>
            )}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
