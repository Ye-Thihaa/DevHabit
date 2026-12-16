import { useCallback, useEffect, useRef, useState } from "react";

export function useCityFullscreen() {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const ownsNativeFullscreen = useRef(false);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const exitFullscreen = useCallback(async () => {
    if (ownsNativeFullscreen.current && document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Expanded-page mode can still be closed if native fullscreen fails.
      }
    }
    ownsNativeFullscreen.current = false;
    setIsFullscreen(false);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      await exitFullscreen();
      return;
    }
    previousFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setIsFullscreen(true);
    // Fullscreen the document so portalled menus and dialogs remain available.
    // The workspace itself fills the screen through CSS without remounting R3F.
    if (
      !document.fullscreenElement &&
      typeof document.documentElement.requestFullscreen === "function"
    ) {
      ownsNativeFullscreen.current = true;
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        ownsNativeFullscreen.current = false;
        // Keep the expanded workspace as a fallback in unsupported/embedded browsers.
      }
    }
  }, [isFullscreen, exitFullscreen]);

  useEffect(() => {
    const sync = () => {
      if (ownsNativeFullscreen.current && !document.fullscreenElement) {
        ownsNativeFullscreen.current = false;
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      if (ownsNativeFullscreen.current && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const workspace = workspaceRef.current;
    const shell = workspace?.closest(".app-shell");
    const obscured = new Set([
      ...(shell?.querySelectorAll<HTMLElement>(":scope > aside, :scope > div > header") ?? []),
      ...[...(workspace?.parentElement?.children ?? [])].filter(
        (element): element is HTMLElement =>
          element instanceof HTMLElement && element !== workspace,
      ),
    ]);
    const previousInert = [...obscured].map((element) => ({ element, inert: element.inert }));
    obscured.forEach((element) => {
      element.inert = true;
    });
    const frame = requestAnimationFrame(() =>
      workspaceRef.current?.querySelector<HTMLButtonElement>("[data-exit-fullscreen]")?.focus(),
    );
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const workspace = workspaceRef.current;
      if (!workspace) return;
      // Let portalled dialogs and menus handle their own Escape/Tab behavior.
      if (
        event.target instanceof HTMLElement &&
        !workspace.contains(event.target) &&
        event.target !== document.body &&
        event.target !== document.documentElement
      )
        return;
      if (event.key === "Escape") {
        event.preventDefault();
        void exitFullscreen();
      }
      if (event.key === "Tab") {
        const elements = [
          ...workspace.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]',
          ),
        ].filter(
          (element) =>
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== "hidden",
        );
        const first = elements[0];
        const last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = overflow;
      previousInert.forEach(({ element, inert }) => {
        element.inert = inert;
      });
      if (previousFocus.current?.isConnected) previousFocus.current.focus();
    };
  }, [isFullscreen, exitFullscreen]);

  return { workspaceRef, isFullscreen, toggleFullscreen, exitFullscreen };
}
