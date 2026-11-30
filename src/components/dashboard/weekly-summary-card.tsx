import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import { toast } from "sonner";

import { Card } from "@/components/dashboard/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { daysAgoStr } from "@/lib/dates";
import { api } from "@convex/_generated/api";

export function WeeklySummaryCard() {
  const generateWeeklySummary = useAction(api.weeklySummary.generateWeeklySummary);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<{ start: string; end: string } | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setSummary(null);
    const startDate = daysAgoStr(6);
    const endDate = daysAgoStr(0);
    try {
      const result = await generateWeeklySummary({ startDate, endDate });
      setSummary(result);
      setRange({ start: startDate, end: endDate });
      toast.success("Weekly summary generated.");
    } catch (err) {
      const msg = err instanceof ConvexError ? (err.data as string) : "Failed to generate summary.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      title="Weekly AI summary"
      description="A plain-language read on the last seven days of logs and commits."
      icon={Sparkles}
    >
      <Button variant="outline" disabled={loading} onClick={handleGenerate}>
        {loading && <Loader2 className="size-4 animate-spin" />}
        {loading ? "Generating…" : "Generate Weekly Summary"}
      </Button>

      {error && <p className="mt-3 font-mono text-xs text-destructive">{error}</p>}

      {loading && (
        <div className="mt-4 space-y-2.5 rounded-xl border border-border bg-muted/40 p-4">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-11/12" />
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="mt-2 h-3 w-44" />
        </div>
      )}

      {summary && (
        <div className="animate-content-in mt-4 rounded-xl border border-border bg-muted/40 p-4">
          <p className="text-sm leading-relaxed text-foreground">{summary}</p>
          {range && (
            <p className="mt-3 font-mono text-xs text-muted-foreground">
              Generated from logs · {range.start} → {range.end}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
