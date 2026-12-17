import {
  useAuthActions as useRealAuthActions,
  useConvexAuth as useRealConvexAuth,
} from "@convex-dev/auth/react";
import { createContext, useContext } from "react";

export type AuthState = {
  isLoading: boolean;
  isAuthenticated: boolean;
};

export type AuthActions = ReturnType<typeof useRealAuthActions>;

export const LocalAuthStateContext = createContext<AuthState | null>(null);
export const AuthActionsOverrideContext = createContext<AuthActions | null>(null);

export function hasConvexUrl(): boolean {
  const url = import.meta.env.VITE_CONVEX_URL;
  return typeof url === "string" && url.trim().length > 0;
}

export function isEmbeddedInIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function useConvexAuth(): AuthState {
  const local = useContext(LocalAuthStateContext);
  if (local !== null) {
    return local;
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useRealConvexAuth();
}

export function useAuthActions(): AuthActions {
  const override = useContext(AuthActionsOverrideContext);
  if (override !== null) {
    return override;
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useRealAuthActions();
}
