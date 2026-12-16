import {
  ConvexAuthProvider,
  useAuthActions as useRealAuthActions,
  useConvexAuth as useRealConvexAuth,
} from "@convex-dev/auth/react";
import { ConvexProvider, type ConvexReactClient } from "convex/react";
import type { FunctionReference } from "convex/server";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const AUTH_STORAGE_KEY = "devhabit:local-auth";
const CONVEX_VERIFIER_KEY = "__convexAuthOAuthVerifier";

type AuthState = {
  isLoading: boolean;
  isAuthenticated: boolean;
};

type AuthActions = ReturnType<typeof useRealAuthActions>;

type SafeStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

type ConvexSignInResult = {
  redirect?: string;
  verifier?: string;
  tokens?: { token: string; refreshToken: string } | null;
};

const LocalAuthStateContext = createContext<AuthState | null>(null);
const AuthActionsOverrideContext = createContext<AuthActions | null>(null);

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

function createSafeStorage(): SafeStorage {
  const memory = new Map<string, string>();
  // A verifier belongs to one redirect in one tab. Keep session tokens in
  // localStorage so returning users and other tabs still share the session.
  const storageFor = (key: string) =>
    key.startsWith(`${CONVEX_VERIFIER_KEY}_`) ? window.sessionStorage : window.localStorage;
  return {
    getItem(key) {
      try {
        return storageFor(key).getItem(key);
      } catch {
        return memory.get(key) ?? null;
      }
    },
    setItem(key, value) {
      try {
        storageFor(key).setItem(key, value);
      } catch {
        memory.set(key, value);
      }
    },
    removeItem(key) {
      try {
        storageFor(key).removeItem(key);
      } catch {
        memory.delete(key);
      }
    },
  };
}

function escapeNamespace(namespace: string): string {
  return namespace.replace(/[^a-zA-Z0-9]/g, "");
}

function isTrustedCallbackOrigin(origin: string): boolean {
  if (typeof window === "undefined") return false;
  if (origin === window.location.origin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === "https:" && parsed.hostname.endsWith(".run.app")) {
      return true;
    }
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function normalizeSignInParams(
  params?: FormData | Record<string, unknown>,
): Record<string, unknown> {
  if (!params) return {};
  if (params instanceof FormData) {
    return Object.fromEntries(params.entries());
  }
  return { ...params };
}

export function AppConvexProvider({
  client,
  isLocal,
  children,
}: {
  client: ConvexReactClient;
  isLocal: boolean;
  children: ReactNode;
}) {
  const safeStorage = useMemo(
    () => (typeof window === "undefined" ? undefined : createSafeStorage()),
    [],
  );

  if (!isLocal) {
    const storageNamespace = client.url;
    return (
      <ConvexAuthProvider
        client={client}
        {...(safeStorage ? { storage: safeStorage } : {})}
        storageNamespace={storageNamespace}
      >
        <RemoteIframeAuthBridge
          client={client}
          storage={safeStorage}
          storageNamespace={storageNamespace}
        >
          {children}
        </RemoteIframeAuthBridge>
      </ConvexAuthProvider>
    );
  }

  return <LocalConvexAuthProvider client={client}>{children}</LocalConvexAuthProvider>;
}

function RemoteIframeAuthBridge({
  client,
  storage,
  storageNamespace,
  children,
}: {
  client: ConvexReactClient;
  storage: SafeStorage | undefined;
  storageNamespace: string;
  children: ReactNode;
}) {
  const realActions = useRealAuthActions();
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const signIn = useCallback<AuthActions["signIn"]>(
    async (provider, params) => {
      const plainParams = normalizeSignInParams(
        params as FormData | Record<string, unknown> | undefined,
      );

      // Outside an iframe, or when finishing a code exchange, use standard Convex Auth.
      if (!isEmbeddedInIframe() || !provider || plainParams.code !== undefined) {
        return realActions.signIn(provider, params);
      }

      // Cancel any in-flight popup listener before starting a new flow.
      cleanupRef.current?.();
      cleanupRef.current = null;

      // Open the popup synchronously during the click event so browsers don't block it.
      const width = 600;
      const height = 720;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        "",
        "devhabit_oauth_popup",
        `width=${width},height=${height},left=${left},top=${top},popup=yes`,
      );

      if (!popup) {
        throw new Error(
          "Pop-up was blocked by your browser. Allow pop-ups for this site and try again.",
        );
      }

      try {
        popup.document.title = "Connecting to GitHub…";
        popup.document.body.innerHTML =
          '<div style="min-height:100vh;display:grid;place-items:center;margin:0;background:#090c12;color:#e5e7eb;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:14px;">Connecting to GitHub…</div>';
      } catch {
        // Ignore cross-origin document write errors if popup reused a previous window.
      }

      let result: ConvexSignInResult;
      try {
        const redirectTo = `${window.location.origin}/auth/callback`;
        const verifierKey = `${CONVEX_VERIFIER_KEY}_${escapeNamespace(storageNamespace)}`;
        const existingVerifier = storage?.getItem(verifierKey) ?? undefined;
        storage?.removeItem(verifierKey);

        result = (await client.action("auth:signIn" as unknown as FunctionReference<"action">, {
          provider,
          params: { ...plainParams, redirectTo },
          verifier: existingVerifier,
        })) as ConvexSignInResult;
      } catch (err) {
        try {
          popup.close();
        } catch {
          // Ignore close errors
        }
        throw err;
      }

      if (!result?.redirect) {
        try {
          popup.close();
        } catch {
          // Ignore close errors
        }
        return realActions.signIn(provider, params);
      }

      const verifierKey = `${CONVEX_VERIFIER_KEY}_${escapeNamespace(storageNamespace)}`;
      if (result.verifier) {
        storage?.setItem(verifierKey, result.verifier);
      }

      // Navigate the popup directly to Convex's OAuth start URL (which 302s to GitHub).
      popup.location.href = result.redirect;

      return await new Promise<{ signingIn: boolean; redirect?: URL }>((resolve, reject) => {
        let settled = false;
        let closeGraceTimer: number | null = null;

        const cleanup = () => {
          window.removeEventListener("message", onMessage);
          window.clearInterval(pollTimer);
          if (closeGraceTimer !== null) {
            window.clearTimeout(closeGraceTimer);
            closeGraceTimer = null;
          }
          if (cleanupRef.current === cleanup) {
            cleanupRef.current = null;
          }
        };

        const onMessage = (event: MessageEvent) => {
          if (settled || !isTrustedCallbackOrigin(event.origin)) return;
          const data = event.data as
            { type?: string; code?: unknown; error?: unknown } | null | undefined;
          if (!data || typeof data !== "object") return;

          if (data.type === "OAUTH_AUTH_SUCCESS" && typeof data.code === "string" && data.code) {
            settled = true;
            cleanup();
            try {
              popup.close();
            } catch {
              // Ignore close errors
            }
            void realActions
              .signIn(undefined as unknown as string, { code: data.code })
              .then((res) => resolve(res))
              .catch((err) => reject(err));
          } else if (data.type === "OAUTH_AUTH_ERROR") {
            settled = true;
            cleanup();
            try {
              popup.close();
            } catch {
              // Ignore close errors
            }
            const message =
              typeof data.error === "string" && data.error.length > 0
                ? data.error
                : "GitHub sign-in did not complete.";
            reject(new Error(message));
          }
        };

        const pollTimer = window.setInterval(() => {
          if (settled) return;
          if (popup.closed && closeGraceTimer === null) {
            // Brief grace window so a postMessage sent right before window.close() arrives first.
            closeGraceTimer = window.setTimeout(() => {
              if (!settled) {
                settled = true;
                cleanup();
                resolve({ signingIn: false });
              }
            }, 600);
          }
        }, 350);

        cleanupRef.current = cleanup;
        window.addEventListener("message", onMessage);
      });
    },
    [client, realActions, storage, storageNamespace],
  );

  const actions = useMemo<AuthActions>(
    () => ({ signIn, signOut: realActions.signOut }),
    [signIn, realActions.signOut],
  );

  return (
    <AuthActionsOverrideContext.Provider value={actions}>
      {children}
    </AuthActionsOverrideContext.Provider>
  );
}

function LocalConvexAuthProvider({
  client,
  children,
}: {
  client: ConvexReactClient;
  children: ReactNode;
}) {
  // Start in loading state on SSR and first hydration pass so protected routes
  // don't redirect before reading persisted local auth state.
  const [state, setState] = useState<AuthState>({
    isLoading: true,
    isAuthenticated: false,
  });

  useEffect(() => {
    let signedIn = false;
    try {
      signedIn = window.localStorage.getItem(AUTH_STORAGE_KEY) === "1";
    } catch {
      signedIn = false;
    }
    setState({ isLoading: false, isAuthenticated: signedIn });
  }, []);

  const signIn = useCallback(async () => {
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    setState({ isLoading: false, isAuthenticated: true });
    return { signingIn: true };
  }, []);

  const signOut = useCallback(async () => {
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setState({ isLoading: false, isAuthenticated: false });
  }, []);

  const actions = useMemo<AuthActions>(() => ({ signIn, signOut }), [signIn, signOut]);

  return (
    <LocalAuthStateContext.Provider value={state}>
      <AuthActionsOverrideContext.Provider value={actions}>
        <ConvexProvider client={client}>{children}</ConvexProvider>
      </AuthActionsOverrideContext.Provider>
    </LocalAuthStateContext.Provider>
  );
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
