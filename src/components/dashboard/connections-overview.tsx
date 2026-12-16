import { ConnectionHealthStatus } from "./connection-health-status";
export function ConnectionsOverview() {
  return (
    <section className="mb-6 space-y-4" aria-label="Connection health overview">
      <div>
        <h2 className="text-xl font-semibold">Connection health</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Saved credentials, successful syncs and received activity are separate checks.
        </p>
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-3">
        {(["github", "wakatime", "leetcode"] as const).map((provider) => (
          <section
            key={provider}
            className="min-w-0 rounded-2xl border border-border/60 bg-card p-4"
          >
            <h3 className="mb-3 text-base font-semibold">
              {provider === "github" ? "GitHub" : provider === "wakatime" ? "WakaTime" : "LeetCode"}
            </h3>
            <ConnectionHealthStatus provider={provider} settingsPage compact />
          </section>
        ))}
      </div>
    </section>
  );
}
