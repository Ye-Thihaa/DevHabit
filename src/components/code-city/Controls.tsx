import { Pause, Play, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

import type { ColorMetric, HeightMetric } from "./types";

type ControlsProps = {
  colorMetric: ColorMetric;
  heightMetric: HeightMetric;
  isPlaying: boolean;
  lowDetail: boolean;
  rangeWeeks: number;
  speed: number;
  onColorMetricChange: (value: ColorMetric) => void;
  onHeightMetricChange: (value: HeightMetric) => void;
  onLowDetailChange: (value: boolean) => void;
  onPlayPause: () => void;
  onRangeWeeksChange: (value: number) => void;
  onResetCamera: () => void;
  onSpeedChange: (value: number) => void;
  citizensEnabled: boolean;
  citizenCount: number;
  followTour: boolean;
  onCitizensEnabled: (value: boolean) => void;
  onCitizenCount: (value: number) => void;
  onFollowTour: (value: boolean) => void;
};

export function Controls({
  colorMetric,
  heightMetric,
  isPlaying,
  lowDetail,
  rangeWeeks,
  speed,
  onColorMetricChange,
  onHeightMetricChange,
  onLowDetailChange,
  onPlayPause,
  onRangeWeeksChange,
  onResetCamera,
  onSpeedChange,
  citizensEnabled,
  citizenCount,
  followTour,
  onCitizensEnabled,
  onCitizenCount,
  onFollowTour,
}: ControlsProps) {
  return (
    <div className="grid gap-4 rounded-xl border border-border bg-card p-4 shadow-card sm:grid-cols-2 xl:grid-cols-4">
      <div className="space-y-2">
        <Label htmlFor="city-height-metric">Building height</Label>
        <Select
          value={heightMetric}
          onValueChange={(value) => onHeightMetricChange(value as HeightMetric)}
        >
          <SelectTrigger id="city-height-metric" aria-label="Building height metric">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="linesChanged">Lines changed</SelectItem>
            <SelectItem value="complexity">Complexity</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="city-color-metric">Building color</Label>
        <Select
          value={colorMetric}
          onValueChange={(value) => onColorMetricChange(value as ColorMetric)}
        >
          <SelectTrigger id="city-color-metric" aria-label="Building color metric">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="testCoverage">Test coverage</SelectItem>
            <SelectItem value="bugDensity">Bug density</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="city-range">Date range</Label>
          <span className="font-mono text-xs text-muted-foreground">{rangeWeeks} weeks</span>
        </div>
        <input
          id="city-range"
          className="w-full accent-[var(--color-primary)]"
          type="range"
          min={4}
          max={12}
          step={1}
          value={rangeWeeks}
          aria-label="Visible date range in weeks"
          onChange={(event) => onRangeWeeksChange(Number(event.target.value))}
        />
      </div>
      <div className="flex flex-wrap items-end gap-2 sm:col-span-2 xl:col-span-1">
        <Button
          type="button"
          size="sm"
          onClick={onPlayPause}
          aria-label={isPlaying ? "Pause timeline" : "Play timeline"}
        >
          {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
          {isPlaying ? "Pause" : "Play"}
        </Button>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Speed</span>
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-foreground"
            value={speed}
            aria-label="Timeline speed"
            onChange={(event) => onSpeedChange(Number(event.target.value))}
          >
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
          </select>
        </label>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onResetCamera}
          aria-label="Reset camera"
        >
          <RotateCcw className="size-4" />
        </Button>
        <label className="flex h-9 items-center gap-2 rounded-md border border-border px-2 text-xs text-muted-foreground">
          <Switch
            checked={lowDetail}
            onCheckedChange={onLowDetailChange}
            aria-label="Low detail mode"
          />
          Low detail
        </label>
      </div>
      <div className="space-y-2 sm:col-span-2 xl:col-span-4">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={citizensEnabled}
              onChange={(event) => onCitizensEnabled(event.target.checked)}
            />
            Citizens
          </label>
          <label className="min-w-48 flex-1 text-sm">
            Townspeople · {citizenCount}
            <input
              aria-label="Townspeople count"
              type="range"
              min={20}
              max={40}
              value={citizenCount}
              onChange={(event) => onCitizenCount(Number(event.target.value))}
              className="block h-11 w-full accent-primary"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={followTour}
              onChange={(event) => onFollowTour(event.target.checked)}
            />
            Follow cam during Show Mode
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Low detail keeps eight neighbors. Simulation reviewers and workload adjust street activity
          up to forty neighbors.
        </p>
      </div>
    </div>
  );
}
