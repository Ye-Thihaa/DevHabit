import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";

// No auth-flow changes: link imported slots only after Convex Auth is ready.
export function useGithubTeamMemberships(authenticated = true) {
  const claim = useMutation(api.githubCollaborators.claimMine);
  const attempted = useRef(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!authenticated) {
      attempted.current = false;
      return;
    }
    if (attempted.current) return;
    attempted.current = true;
    let mounted = true;
    void claim({}).catch(() => {
      if (mounted)
        setError(
          "Automatic GitHub team linking is unavailable. Your existing teams still work; reload to try again.",
        );
    });
    return () => {
      mounted = false;
    };
  }, [authenticated, claim]);
  return error;
}
