import { loginRandom } from "./seededMetrics";
import type { TeamMember } from "./teamTypes";
export type CityEvent = {
  id: string;
  kind: "merge" | "review" | "fix" | "issue";
  memberLogin: string;
  memberName: string;
  moduleId: string;
  moduleName: string;
  message: string;
  createdAt: number;
};
export type EventStatus = "demo" | "live" | "paused" | "unavailable";
export interface EventSource {
  subscribe(
    listener: (event: CityEvent) => void,
    status: (status: EventStatus) => void,
  ): () => void;
}
export class SimulatedEventSource implements EventSource {
  constructor(
    private members: TeamMember[],
    private modules: { id: string; name: string }[],
    private seed = "devhabit-show",
  ) {}
  subscribe(listener: (event: CityEvent) => void, status: (status: EventStatus) => void) {
    const people = this.members.filter((member) => !member.isDemo);
    const random = loginRandom(this.seed);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let sequence = 0;
    status("demo");
    const schedule = () => {
      timer = setTimeout(
        () => {
          if (stopped) return;
          const person = people[Math.floor(random() * people.length)];
          const module = this.modules[Math.floor(random() * this.modules.length)];
          const kind = (["merge", "review", "fix"] as const)[Math.floor(random() * 3)] ?? "merge";
          if (person && module)
            listener({
              id: `demo-${Date.now()}-${sequence++}`,
              kind,
              memberLogin: person.login,
              memberName: person.displayName,
              moduleId: module.id,
              moduleName: module.name,
              message: `${person.displayName} ${kind === "merge" ? "merged a change" : kind === "review" ? "checked a teammate’s change" : "fixed a problem"} in ${module.name}`,
              createdAt: Date.now(),
            });
          schedule();
        },
        3000 + random() * 3000,
      );
    };
    schedule();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }
}
/** Connect a same-origin SSE/WebSocket transport backed by VERIFIED GitHub webhooks.
 * Verify webhook signatures on the server, deduplicate delivery IDs, and normalize
 * payloads into CityEvent. Never connect a GitHub token directly from the browser.
 */
export class GitHubWebhookEventSource implements EventSource {
  subscribe(_listener: (event: CityEvent) => void, status: (status: EventStatus) => void) {
    status("unavailable");
    return () => {};
  }
}
