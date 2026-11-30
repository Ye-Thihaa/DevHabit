import { AlertCircle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

type Props = {
  title?: string;
  children: ReactNode;
};

type State = {
  hasError: boolean;
  message: string | null;
};

// Isolates rendering or data-shape errors inside a single dashboard card so
// the rest of the view stays usable and the user gets a one-click retry.
export class CardErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false, message: null };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Something went wrong rendering this section.",
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Dashboard card render error:", error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: null });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-card p-5 shadow-card sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive">
              <AlertCircle className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-medium text-foreground">
                {this.props.title ?? "Couldn't display this section"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {this.state.message ?? "An unexpected error occurred while rendering this widget."}
              </p>
              <div className="mt-4">
                <Button variant="outline" size="sm" onClick={this.handleReset}>
                  <RotateCcw className="size-3.5" />
                  Try again
                </Button>
              </div>
            </div>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
