import { useMemo, useState } from "react";
import { defaultParams, simulate } from "./simulation";
import type { SimulationBase } from "./simulation";

export function useSimulation(base: SimulationBase) {
  const [enabled, setEnabled] = useState(false);
  const [custom, setParams] = useState<ReturnType<typeof defaultParams> | null>(null);
  const params = useMemo(() => custom ?? defaultParams(base.teamSize), [custom, base.teamSize]);
  const predictions = useMemo(
    () => (enabled ? simulate(base, params) : base.modules),
    [base, enabled, params],
  );
  return {
    enabled,
    setEnabled,
    params,
    setParams,
    predictions,
    reset: () => {
      setEnabled(false);
      setParams(null);
    },
  };
}
