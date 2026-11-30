import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useConvexAuth, useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { AlertCircle, Github, Loader2, Terminal } from "lucide-react";
import { useEffect, useState } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { api } from "@convex/_generated/api";

export const Route = createFileRoute("/join-team")({
  validateSearch: (search: Record<string, unknown>): { token?: string } => {
    const token = search["token"];
    return typeof token === "string" && token.length > 0 ? { token } : {};
  },
  head: () => ({
    meta: [{ title: "Join team — devhabit" }],
  }),
  component: JoinTeamPage,
});

function JoinTeamPage() {
  const navigate = useNavigate();
  const { token } = Route.useSearch();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signIn } = useAuthActions();
  const acceptInvite = useMutation(api.teams.acceptInvite);

  const [signingIn, setSigningIn] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (isLoading || !isAuthenticated || !token || accepted || accepting) return;
    setAccepting(true);
    acceptInvite({ inviteToken: token })
      .then(() => {
        setAccepted(true);
        navigate({ to: "/team" });
      })
      .catch((err) => {
        setError(err instanceof ConvexError ? (err.data as string) : "Failed to accept invite.");
      })
      .finally(() => setAccepting(false));
  }, [isLoading, isAuthenticated, token, accepted, accepting, acceptInvite, navigate]);

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="grid-backdrop pointer-events-none absolute inset-0 opacity-50" />
      <div className="relative flex items-center justify-between px-4 py-4">
        <span className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
            <Terminal className="size-4" />
          </span>
          <span className="font-semibold tracking-tight">devhabit</span>
        </span>
        <ThemeToggle />
      </div>

      <main className="relative flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-elevated sm:p-8">
          <h1 className="text-xl font-semibold">Join team</h1>

          {!token ? (
            <p className="mt-2 flex items-start gap-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              This invite link is missing its token.
            </p>
          ) : !isAuthenticated ? (
            <>
              <p className="mt-1 text-sm text-muted-foreground">
                Sign in with GitHub to accept this invite.
              </p>
              <Button
                variant="outline"
                className="mt-6 w-full"
                disabled={signingIn}
                onClick={() => {
                  setSigningIn(true);
                  void signIn("github").catch(() => setSigningIn(false));
                }}
              >
                {signingIn ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Github className="size-4" />
                )}
                {signingIn ? "Redirecting to GitHub…" : "Continue with GitHub"}
              </Button>
            </>
          ) : accepting ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Joining…
            </p>
          ) : error ? (
            <p className="mt-2 flex items-start gap-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
}
