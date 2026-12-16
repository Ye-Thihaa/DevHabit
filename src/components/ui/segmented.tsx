import { cn } from "@/lib/utils";

// The same row-of-pills range picker was copy-pasted into three cards with
// slightly different padding each time. One component keeps them identical,
// and keeps them out of `<select>` — a range switch with three options
// shouldn't cost a dropdown to read.

type SegmentedOption<T> = { value: T; label: string };

type SegmentedProps<T> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  "aria-label"?: string;
  className?: string;
};

export function Segmented<T extends string | number>({
  options,
  value,
  onValueChange,
  className,
  ...props
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={props["aria-label"]}
      className={cn("inline-flex rounded-xl border border-border bg-muted/30 p-1", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={(event) => {
              const direction =
                event.key === "ArrowRight" || event.key === "ArrowDown"
                  ? 1
                  : event.key === "ArrowLeft" || event.key === "ArrowUp"
                    ? -1
                    : 0;
              if (!direction && event.key !== "Home" && event.key !== "End") return;
              event.preventDefault();
              const index = options.indexOf(option);
              const nextIndex =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? options.length - 1
                    : (index + direction + options.length) % options.length;
              const next = options[nextIndex];
              if (next) {
                onValueChange(next.value);
                const buttons =
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                    '[role="radio"]',
                  );
                buttons?.[nextIndex]?.focus();
              }
            }}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "min-h-11 min-w-11 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              active
                ? "bg-background text-foreground shadow-card"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
