import { useEffect, useRef, useState } from "react";
import { useAuthToken } from "@convex-dev/auth/react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { issueInputSchema, issueResultSchema } from "./issueTypes";
import { explainHotspot } from "./hotspotExplanation";
import type { CityBuilding } from "./useCityLayout";
import type { TeamMember } from "./teamTypes";
import type { IssueResult } from "./issueTypes";

export function CreateIssueDialog({
  building,
  members,
  kidLabels,
  onClose,
  onSuccess,
}: {
  building: CityBuilding | null;
  members: TeamMember[];
  kidLabels: boolean;
  onClose: () => void;
  onSuccess: (result: IssueResult, moduleId: string) => void;
}) {
  const token = useAuthToken();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [assignee, setAssignee] = useState("");
  const [demo, setDemo] = useState<boolean | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef("");
  useEffect(() => {
    if (!building) return;
    setTitle(`Inspect ${building.name} activity hotspot`);
    setBody(
      `## Code City observation\n\n${explainHotspot(building)}\n\n- [ ] Inspect recent changes\n- [ ] Verify with real metrics\n- [ ] Add focused tests\n\nGenerated from demo/simulation data; this is not evidence of a confirmed bug.`,
    );
    setConfirmed(false);
    setAssignee("");
    setError(null);
    setDemo(null);
    requestId.current = crypto.randomUUID();
    const controller = new AbortController();
    fetch("/api/issues", { signal: controller.signal })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (
          !response.ok ||
          !result ||
          typeof result !== "object" ||
          !("demo" in result) ||
          typeof result.demo !== "boolean"
        )
          throw new Error("Configuration unavailable");
        setDemo(result.demo);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not check issue mode. Close and try again.");
      });
    return () => controller.abort();
  }, [building]);
  const submit = async () => {
    if (!building || demo === null || busy) return;
    const input = issueInputSchema.safeParse({
      title,
      body,
      assignee: assignee || null,
      confirmReal: confirmed,
      requestId: requestId.current,
    });
    if (!input.success) {
      setError("Use a title of 5–200 characters and a description of 10–8000 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/issues", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(input.data),
      });
      const payload: unknown = await response.json();
      if (!response.ok)
        throw new Error(
          payload &&
            typeof payload === "object" &&
            "error" in payload &&
            typeof payload.error === "string"
            ? payload.error
            : "Issue creation failed.",
        );
      const result = issueResultSchema.parse(payload);
      toast.success(
        result.demo ? `Demo issue #${result.number}` : `GitHub issue #${result.number} created`,
        result.url
          ? {
              action: {
                label: "Open issue",
                onClick: () => window.open(result.url ?? "", "_blank", "noopener,noreferrer"),
              },
            }
          : undefined,
      );
      onSuccess(result, building.id);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the issue.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={Boolean(building)}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto [&>button:last-child]:min-h-11 [&>button:last-child]:min-w-11">
        <DialogTitle>{kidLabels ? "Send a help note" : "Create a GitHub issue"}</DialogTitle>
        <DialogDescription>
          {demo === null
            ? "Checking issue mode…"
            : demo
              ? "Demo mode: no GitHub issue will be created."
              : "Live mode: this publishes a real issue to the configured repository."}
        </DialogDescription>
        <label className="text-sm">
          Title
          <input
            maxLength={200}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setConfirmed(false);
            }}
            className="mt-1 h-11 w-full rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="text-sm">
          {kidLabels ? "Help note" : "Description"}
          <textarea
            maxLength={8000}
            rows={7}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setConfirmed(false);
            }}
            className="mt-1 w-full rounded-md border border-input bg-background p-3"
          />
        </label>
        <label className="text-sm">
          {kidLabels ? "Ask a teammate" : "Assignee"}
          <select
            aria-label="Issue assignee"
            value={assignee}
            onChange={(e) => {
              setAssignee(e.target.value);
              setConfirmed(false);
            }}
            className="mt-1 h-11 w-full rounded-md border border-input bg-background px-3"
          >
            <option value="">Unassigned</option>
            {members
              .filter((member) => !member.isDemo)
              .map((member) => (
                <option key={member.login} value={member.login}>
                  {member.displayName} (@{member.login})
                </option>
              ))}
          </select>
        </label>
        {demo === false && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            I confirm: publish this title, body, and assignment as a real GitHub issue.
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button
          className="min-h-11"
          disabled={busy || demo === null || (demo === false && !confirmed)}
          onClick={() => void submit()}
        >
          {busy ? "Sending…" : demo === false ? "Create real GitHub issue" : "Create demo issue"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
