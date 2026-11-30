import type { CityBuilding } from "./useCityLayout";
import { Button } from "@/components/ui/button";
import { explainHotspot } from "./hotspotExplanation";
export function HotspotDetail({
  building,
  kidLabels,
  onCreate,
}: {
  building: CityBuilding;
  kidLabels: boolean;
  onCreate: () => void;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold">
        {kidLabels ? "Why does this neighborhood glow?" : "Why is this red?"}
      </h3>
      <p className="my-3 text-sm leading-relaxed text-muted-foreground">
        {explainHotspot(building)}
      </p>
      <Button variant="outline" className="min-h-11" onClick={onCreate}>
        {kidLabels ? "Send a help note" : "Create issue"}
      </Button>
    </section>
  );
}
