import { Skeleton } from "@/components/ui/skeleton";

export function SidebarUserSkeleton({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={collapsed ? "flex flex-col items-center gap-2" : "flex items-center gap-2.5"}>
      <Skeleton className="size-8 shrink-0 rounded-full" />
      {!collapsed && (
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-2.5 w-16" />
        </div>
      )}
    </div>
  );
}

export function KpiStripSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Loading summary metrics">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-card p-4 shadow-card">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="mt-2.5 h-7 w-16" />
        </div>
      ))}
    </div>
  );
}

export function TodayCodingSkeleton() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="rounded-xl border border-border bg-muted/40 px-5 py-4">
        <Skeleton className="h-10 w-28" />
        <Skeleton className="mx-auto mt-2 h-2.5 w-14" />
      </div>
      <div className="min-w-[160px] flex-1 space-y-2.5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3.5 w-44" />
        <Skeleton className="h-1.5 w-40 rounded-full" />
      </div>
    </div>
  );
}

export function StreakSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-muted/30 px-3 py-2.5">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="mt-2 h-7 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-[108px] w-full rounded-lg" />
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-3 w-48" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  );
}

export function AchievementsSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-4 w-24" />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-muted/30 p-3">
            <div className="flex items-start gap-2">
              <Skeleton className="mt-0.5 size-5 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
            <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BurnoutSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-baseline gap-3">
        <Skeleton className="h-10 w-14" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3.5 w-32" />
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-3">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        ))}
      </div>
      <div className="border-t border-border pt-4">
        <Skeleton className="h-8 w-48 rounded-md" />
      </div>
    </div>
  );
}

export function ChartSkeleton({ heightClass = "h-56" }: { heightClass?: string }) {
  return (
    <div
      className={`flex ${heightClass} w-full flex-col justify-between rounded-xl border border-border/60 bg-muted/20 p-4`}
    >
      <div className="flex h-full items-end gap-2 pt-2">
        {[38, 62, 48, 74, 58, 82, 66, 70, 52, 78, 60, 68].map((pct, i) => (
          <Skeleton key={i} className="flex-1 rounded-t-sm" style={{ height: `${pct}%` }} />
        ))}
      </div>
      <div className="mt-3 flex justify-between gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-2.5 w-10" />
        ))}
      </div>
    </div>
  );
}

export function BreakdownSkeleton({ showBuckets = false }: { showBuckets?: boolean }) {
  return (
    <div className="space-y-4">
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-3 w-full rounded-full" />
      <div className="space-y-2.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-2 shrink-0 rounded-full" />
            <Skeleton className="h-3.5 flex-1" />
            <Skeleton className="h-3 w-8 shrink-0" />
            <Skeleton className="h-3.5 w-12 shrink-0" />
            <Skeleton className="h-3.5 w-8 shrink-0" />
          </div>
        ))}
      </div>
      {showBuckets && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-20 rounded-full" />
          ))}
        </div>
      )}
    </div>
  );
}

export function ProductivitySkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-baseline gap-3">
        <Skeleton className="h-10 w-16" />
        <Skeleton className="h-4 w-44" />
      </div>
      <Skeleton className="h-2 w-full rounded-full" />
      <div className="space-y-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-3.5 flex-1" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3.5 w-10" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExperienceSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-muted/30 px-3 py-2.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-2 h-6 w-14" />
          </div>
        ))}
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
    </div>
  );
}

export function AccuracySkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-muted/30 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-3.5 w-5/6" />
          <div className="grid grid-cols-3 gap-2 pt-1">
            {Array.from({ length: 3 }).map((__, j) => (
              <div key={j} className="space-y-1">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-12" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function RepoProfileSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-4 w-48" />
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-6 w-20 rounded-full" />
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-border bg-muted/30 px-3 py-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3.5 w-10" />
            </div>
            <Skeleton className="h-3 w-5/6" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DataQualitySkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-56" />
        <Skeleton className="h-3 w-full rounded-full" />
        <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-3 w-28 shrink-0" />
            <Skeleton className="h-1.5 flex-1 rounded-full" />
            <Skeleton className="h-3 w-10 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DescriptiveSkeleton() {
  return (
    <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5"
        >
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3.5 w-14" />
        </div>
      ))}
    </div>
  );
}

export function CorrelationsSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-7 w-44 rounded-full" />
      <div className="space-y-2 pt-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5"
          >
            <Skeleton className="mt-0.5 size-6 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LagSkeleton() {
  return (
    <div className="mt-5 space-y-3">
      <Skeleton className="h-4 w-3/4" />
      <div className="space-y-2 pt-1">
        {[72, 90, 48, 30].map((w, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-3.5 w-20 shrink-0 sm:w-24" />
            <div className="h-6 flex-1 overflow-hidden rounded-md bg-muted/50">
              <Skeleton className="h-full rounded-md" style={{ width: `${w}%` }} />
            </div>
            <Skeleton className="h-3.5 w-20 shrink-0 sm:w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PredictionResultSkeleton() {
  return (
    <div className="mt-5 rounded-xl border border-border bg-muted/40 p-4 space-y-2.5">
      <Skeleton className="h-3.5 w-40" />
      <Skeleton className="h-9 w-24" />
      <Skeleton className="h-4 w-44" />
      <Skeleton className="h-3 w-full" />
    </div>
  );
}

export function SyncCardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-full rounded-lg" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-36 rounded-md" />
        <Skeleton className="h-9 w-28 rounded-md" />
      </div>
      <Skeleton className="h-3 w-5/6" />
    </div>
  );
}

export function SettingsFieldSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-10 w-full rounded-lg" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-28 rounded-md" />
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>
    </div>
  );
}

export function AppShellSkeleton({
  variant = "dashboard",
}: {
  variant?: "dashboard" | "log" | "settings" | "about";
}) {
  return (
    <div
      className="min-h-screen min-w-0 overflow-x-clip lg:grid lg:grid-cols-[248px_minmax(0,1fr)]"
      aria-busy="true"
    >
      <aside className="sticky top-0 z-20 hidden h-screen min-h-0 overflow-hidden border-r border-border bg-card/40 p-4 lg:flex lg:flex-col lg:gap-6">
        <div className="flex items-center gap-2.5 px-1 pt-1">
          <Skeleton className="size-8 rounded-lg" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="flex-1 space-y-6">
          {[4, 3].map((count, s) => (
            <div key={s} className="space-y-2">
              <Skeleton className="mx-2 h-3 w-16" />
              {Array.from({ length: count }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full rounded-lg" />
              ))}
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <SidebarUserSkeleton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col overflow-x-clip">
        <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <Skeleton className="size-9 rounded-md lg:hidden" />
            <Skeleton className="h-5 w-36" />
            <div className="ml-auto flex items-center gap-2">
              <Skeleton className="h-8 w-24 rounded-md" />
              <Skeleton className="size-9 rounded-md" />
            </div>
          </div>
        </header>

        <main className="mx-auto min-w-0 w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Skeleton className="mb-6 h-4 w-full max-w-xl" />

          {variant === "dashboard" && (
            <div className="space-y-6">
              <KpiStripSkeleton />
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6 space-y-4"
                  >
                    <div className="flex items-start gap-3">
                      <Skeleton className="size-8 shrink-0 rounded-lg" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-36" />
                        <Skeleton className="h-3.5 w-3/4" />
                      </div>
                    </div>
                    <Skeleton className="h-36 w-full rounded-xl" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {variant === "log" && (
            <div className="max-w-3xl space-y-6">
              <Skeleton className="h-16 w-full rounded-lg" />
              <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-7 space-y-6">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-10 w-64 rounded-md" />
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="space-y-2">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-11 w-full rounded-xl" />
                    </div>
                  ))}
                </div>
                <div className="grid gap-5 sm:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="space-y-2">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-11 w-full rounded-xl" />
                    </div>
                  ))}
                </div>
                <Skeleton className="h-9 w-28 rounded-md" />
              </div>
            </div>
          )}

          {variant === "settings" && (
            <div className="max-w-2xl space-y-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-7 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <Skeleton className="size-8 shrink-0 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3.5 w-full" />
                    </div>
                  </div>
                  <SettingsFieldSkeleton />
                </div>
              ))}
            </div>
          )}

          {variant === "about" && (
            <div className="max-w-3xl space-y-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6 space-y-3"
                >
                  <Skeleton className="h-5 w-52" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-11/12" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
