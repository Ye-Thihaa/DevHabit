import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { ThreeEvent } from "@react-three/fiber";

import { AppShell } from "@/components/app-shell";
import { Controls } from "@/components/code-city/Controls";
import { DetailPanel } from "@/components/code-city/DetailPanel";
import { Legend } from "@/components/code-city/Legend";
import { generateMockCodeCityData } from "@/components/code-city/mockData";
import { Tooltip } from "@/components/code-city/Tooltip";
import type { CityBuilding } from "@/components/code-city/useCityLayout";
import { useCityLayout } from "@/components/code-city/useCityLayout";
import type { ColorMetric, HeightMetric } from "@/components/code-city/types";
import { useTeam } from "./useTeam";
import { TeamRoster } from "./TeamRoster";
import { MemberPanel } from "./MemberPanel";
import { ShowModeTour } from "./ShowModeTour";
import { earnedBadges, loginRandom } from "./seededMetrics";
import type { CameraCommand, TeamCelebration, TeamMode } from "./teamTypes";
import {
  Award,
  VolumeX,
  Users,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Play,
  Pause,
  Copy,
  Maximize,
  Minimize,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useSavedViews } from "./savedViews";
import { useSimulation } from "./useSimulation";
import { WhatIfPanel } from "./WhatIfPanel";
import { ComparisonStrip } from "./ComparisonStrip";
import { averageMetrics } from "./simulation";
import { useChallenges } from "./useChallenges";
import { ChallengesMenu } from "./ChallengesMenu";
import { ChallengeHUD } from "./ChallengeHUD";
import { useEventSource } from "./useEventSource";
import { EventFeed } from "./EventFeed";
import { CommandPalette } from "./CommandPalette";
import { HotspotDetail } from "./HotspotDetail";
import { CreateIssueDialog } from "./CreateIssueDialog";
import type { CityEvent } from "./events";
import type { IssueResult } from "./issueTypes";
import { CitizenCard, CitizenPicker } from "./CitizenCard";
import { createCitizenDefinitions, effectiveTownCount } from "./citizenBehaviors";
import type { CitizenInfo, VisitorCitizen } from "./citizenBehaviors";
import { initialReplayState, replayIsPlaying, replayReducer } from "./replay";
import { useCityFullscreen } from "./useCityFullscreen";
import "./fullscreen.css";

const CityScene = lazy(() => import("@/components/code-city/CityScene"));

function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reducedMotion;
}

export function CodeCityPage() {
  const { workspaceRef, isFullscreen, toggleFullscreen, exitFullscreen } = useCityFullscreen();
  const [fullscreenOptionsOpen, setFullscreenOptionsOpen] = useState(false);
  const { view, patch, setWeek: setWeekIndex } = useSavedViews();
  const data = useMemo(() => generateMockCodeCityData(), []);
  const moduleIds = useMemo(
    () => data.repos.flatMap((repo) => repo.modules.map((module) => module.id)),
    [data],
  );
  const team = useTeam(data.weeks, moduleIds);
  const logins = useMemo(() => team.members.map((member) => member.login), [team.members]);
  const mode = view.mode;
  const setMode = useCallback((mode: TeamMode) => patch({ mode }), [patch]);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>({ id: 0, action: "zoomIn" });
  const moveCamera = (action: CameraCommand["action"]) => {
    releaseCitizen();
    setCameraCommand((current) => ({ id: current.id + 1, action }));
  };
  const selectedLogin = view.member || null;
  const setSelectedLogin = useCallback(
    (member: string | null) => patch({ member: member ?? "", module: "" }),
    [patch],
  );
  const kidLabels = view.kid;
  const setKidLabels = (kid: boolean) => patch({ kid });
  const [showMode, setShowMode] = useState(true);
  const [touring, setTouring] = useState(false);
  const [issueBuilding, setIssueBuilding] = useState<CityBuilding | null>(null);
  const [sceneEvents, setSceneEvents] = useState<CityEvent[]>([]);
  const [celebration, setCelebration] = useState<TeamCelebration | null>(null);
  const previousReplay = useRef<{ login: string | null; index: number }>({
    login: null,
    index: 11,
  });
  const reducedMotion = useReducedMotion();
  const heightMetric = view.height;
  const setHeightMetric = (height: HeightMetric) => patch({ height });
  const colorMetric = view.color;
  const setColorMetric = (color: ColorMetric) => patch({ color });
  const rangeWeeks = view.range;
  const setRangeWeeks = (range: number) => patch({ range, week: range - 1 });
  const weekIndex = view.week;
  const [replay, dispatchReplay] = useReducer(replayReducer, initialReplayState);
  const isPlaying = replayIsPlaying(replay);
  const toggleReplay = () => dispatchReplay({ type: "toggle" });
  const setTourPlaying = useCallback(
    (playing: boolean) => dispatchReplay({ type: "tour", playing }),
    [],
  );
  const speed = view.speed;
  const setSpeed = (speed: number) => patch({ speed });
  const lowDetail = view.low;
  const setLowDetail = (low: boolean) => patch({ low });
  const [resetKey, setResetKey] = useState(0);
  const [selected, setSelected] = useState<CityBuilding | null>(null);
  const [citizensEnabled, setCitizensEnabled] = useState(true);
  const [citizenCount, setCitizenCount] = useState(28);
  const [followTour, setFollowTour] = useState(true);
  const [visitors, setVisitors] = useState<VisitorCitizen[]>([]);
  const [citizenFollowId, setCitizenFollowId] = useState<string | null>(null);
  const [citizenDetails, setCitizenDetails] = useState<CitizenInfo | null>(null);
  const rideTimer = useRef<number | null>(null);
  const rideRandom = useRef(loginRandom("citizen-tour"));
  const releaseCitizen = useCallback(() => {
    setCitizenFollowId(null);
    setCitizenDetails(null);
    if (rideTimer.current !== null) window.clearTimeout(rideTimer.current);
    rideTimer.current = null;
  }, []);
  useEffect(
    () => () => {
      if (rideTimer.current !== null) window.clearTimeout(rideTimer.current);
    },
    [],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") releaseCitizen();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [releaseCitizen]);
  useEffect(() => {
    if (!citizensEnabled || mode === "galaxy") releaseCitizen();
  }, [citizensEnabled, mode, releaseCitizen]);
  useEffect(() => {
    if (citizensEnabled && selectedLogin) {
      setCitizenFollowId(`team:${selectedLogin}`);
      setCitizenDetails(null);
    }
  }, [selectedLogin, citizensEnabled]);
  const pickCitizen = (info: CitizenInfo) => {
    if (citizenFollowId === info.id) releaseCitizen();
    else {
      setCitizenFollowId(info.id);
      setCitizenDetails(info);
      if (mode === "galaxy") setMode("city");
    }
  };
  const [hovered, setHovered] = useState<{ building: CityBuilding; x: number; y: number } | null>(
    null,
  );
  const absoluteWeek = data.weeks.length - rangeWeeks + weekIndex;
  const selectedMember = team.members.find((member) => member.login === selectedLogin) ?? null;
  const activityData = useMemo(
    () =>
      team.members.length
        ? {
            ...data,
            repos: data.repos.map((repo) => ({
              ...repo,
              modules: repo.modules.map((module) => ({
                ...module,
                topContributors: team.members
                  .filter((member) =>
                    member.weeks.some((week) => week.modulesTouched.includes(module.id)),
                  )
                  .map((member) => member.displayName),
                commitsByWeek: data.weeks.map((weekStart, index) => ({
                  weekStart,
                  value: team.members.reduce((total, member) => {
                    const week = member.weeks[index];
                    return (
                      total +
                      (week?.modulesTouched.includes(module.id)
                        ? Math.round(week.commits / Math.max(1, week.modulesTouched.length))
                        : 0)
                    );
                  }, 0),
                })),
              })),
            })),
          }
        : data,
    [data, team.members],
  );
  const baselineBuildings = useCityLayout(
    activityData,
    heightMetric,
    colorMetric,
    weekIndex,
    rangeWeeks,
  );
  const modules = useMemo(() => activityData.repos.flatMap((repo) => repo.modules), [activityData]);
  const baseState = useMemo(
    () => ({
      teamSize: Math.max(1, team.members.length),
      modules: modules.map((module) => ({
        id: module.id,
        name: module.name,
        reviewWaitHours: 6 + module.complexity / 40,
        cycleHours: 18 + module.complexity / 20,
        bugDensity: module.bugDensity,
        throughput: Math.max(
          1,
          module.commitsByWeek.reduce((sum, week) => sum + week.value, 0) /
            Math.max(1, module.commitsByWeek.length) /
            4,
        ),
      })),
    }),
    [modules, team.members.length],
  );
  const simulation = useSimulation(baseState);
  const challenge = useChallenges(baseState.modules, simulation.predictions, simulation.enabled);
  const feed = useEventSource(team.members, modules);
  const buildings = useMemo(
    () =>
      baselineBuildings.map((building, index) => {
        const predicted = simulation.predictions[index];
        const baseline = baseState.modules[index];
        if (!simulation.enabled || !predicted || !baseline) return building;
        return {
          ...building,
          height: Math.max(
            0.3,
            building.height *
              Math.min(2, predicted.throughput / Math.max(0.01, baseline.throughput)),
          ),
          bugDensity: predicted.bugDensity,
          hotspot: predicted.bugDensity > 0.5,
          color:
            predicted.bugDensity > 0.5
              ? "#fb7185"
              : predicted.bugDensity > 0.25
                ? "#fbbf24"
                : "#38bdf8",
        };
      }),
    [baselineBuildings, baseState.modules, simulation.enabled, simulation.predictions],
  );
  const flowSpeed = Math.min(
    3,
    Math.max(
      0.2,
      averageMetrics(simulation.predictions).throughput /
        Math.max(0.1, averageMetrics(baseState.modules).throughput),
    ),
  );
  const citizenReviewers = simulation.enabled ? simulation.params.reviewers : 2;
  const townCount = effectiveTownCount(
    citizenCount,
    lowDetail,
    citizenReviewers,
    simulation.enabled ? flowSpeed : 1,
  );
  const citizenDefinitions = useMemo(
    () => createCitizenDefinitions(team.members, visitors, townCount),
    [team.members, visitors, townCount],
  );
  const requestCitizenRide = useCallback(() => {
    if (!citizensEnabled || reducedMotion) return;
    if (rideTimer.current !== null) window.clearTimeout(rideTimer.current);
    setMode("city");
    setCitizenFollowId(`town:${Math.floor(rideRandom.current() * Math.max(1, townCount))}`);
    setCitizenDetails(null);
    rideTimer.current = window.setTimeout(releaseCitizen, 5500);
  }, [citizensEnabled, reducedMotion, setMode, townCount, releaseCitizen]);
  const tourCitizenRide = useCallback(() => {
    if (followTour) requestCitizenRide();
  }, [followTour, requestCitizenRide]);
  const addSceneEvent = useCallback(
    (event: CityEvent) => setSceneEvents((current) => [event, ...current].slice(0, 4)),
    [],
  );
  const newestEvent = feed.events[0];
  useEffect(() => {
    if (newestEvent && feed.mode !== "paused") addSceneEvent(newestEvent);
  }, [newestEvent, feed.mode, addSceneEvent]);
  useEffect(() => {
    if (!sceneEvents.length) return;
    const timer = window.setTimeout(
      () =>
        setSceneEvents((current) => current.filter((event) => Date.now() - event.createdAt < 3200)),
      500,
    );
    return () => window.clearTimeout(timer);
  }, [sceneEvents]);
  const challengeWin = useRef<string | null>(null);
  useEffect(() => {
    if (!challenge.won || !challenge.active) {
      challengeWin.current = null;
      return;
    }
    if (challengeWin.current === challenge.active.id) return;
    challengeWin.current = challenge.active.id;
    const member = team.members[0];
    if (member)
      setCelebration({
        login: member.login,
        label: "Shared goal complete!",
        weekIndex: absoluteWeek,
      });
    if (!reducedMotion)
      setCameraCommand((current) => ({ id: current.id + 1, action: "celebrate" }));
    const timer = window.setTimeout(() => setCelebration(null), 3000);
    return () => window.clearTimeout(timer);
  }, [challenge.won, challenge.active, team.members, reducedMotion, absoluteWeek]);
  const onIssueSuccess = (result: IssueResult, moduleId: string) => {
    const member = team.members.find((person) => person.login === result.assignee);
    const module = modules.find((item) => item.id === moduleId);
    if (member && module)
      addSceneEvent({
        id: `issue-${Date.now()}`,
        kind: "issue",
        moduleId,
        moduleName: module.name,
        memberLogin: member.login,
        memberName: member.displayName,
        message: `${result.demo ? "Demo issue" : "Issue"} #${result.number} delivered`,
        createdAt: Date.now(),
      });
  };
  const startChallenge = (id: string) => {
    simulation.setEnabled(true);
    challenge.start(id);
  };
  const selectMember = useCallback(
    (login: string | null) => {
      setSelectedLogin(login);
      setSelected(null);
      if (login && citizensEnabled) {
        setCitizenFollowId(`team:${login}`);
        setCitizenDetails(null);
      }
    },
    [setSelectedLogin, citizensEnabled],
  );
  const inspectBuilding = (building: CityBuilding) => {
    releaseCitizen();
    setSelected(building);
    patch({ module: building.id, ...(mode === "galaxy" ? { mode: "city" as const } : {}) });
  };
  const resetView = () => {
    releaseCitizen();
    selectMember(null);
    setResetKey((key) => key + 1);
  };

  useEffect(() => {
    const previous = previousReplay.current;
    previousReplay.current = { login: selectedLogin, index: absoluteWeek };
    if (
      !isPlaying ||
      reducedMotion ||
      previous.login !== selectedLogin ||
      absoluteWeek !== previous.index + 1
    ) {
      setCelebration(null);
      return;
    }
    const celebrations = (selectedMember ? [selectedMember] : team.members).flatMap((member) => {
      const before = earnedBadges(member.weeks.slice(data.weeks.length - rangeWeeks, absoluteWeek));
      const earned = earnedBadges(
        member.weeks.slice(data.weeks.length - rangeWeeks, absoluteWeek + 1),
      ).filter((badge) => !before.includes(badge));
      return earned.length
        ? [
            {
              login: member.login,
              label: `${member.displayName} · ${earned.join(" · ")}`,
              weekIndex: absoluteWeek,
            },
          ]
        : [];
    });
    setCelebration(celebrations[0] ?? null);
    const timeout = window.setTimeout(() => setCelebration(null), 2500);
    return () => window.clearTimeout(timeout);
  }, [
    absoluteWeek,
    data.weeks.length,
    isPlaying,
    rangeWeeks,
    reducedMotion,
    selectedLogin,
    selectedMember,
    team.members,
  ]);

  useEffect(() => {
    if (!isPlaying || reducedMotion) return;
    const timer = window.setInterval(() => {
      setWeekIndex((current) => (current >= rangeWeeks - 1 ? 0 : current + 1));
    }, 1200 / speed);
    return () => window.clearInterval(timer);
  }, [isPlaying, rangeWeeks, reducedMotion, speed, setWeekIndex]);

  useEffect(() => {
    setSelected(buildings.find((building) => building.id === view.module) ?? null);
  }, [buildings, view.module]);

  const handleHover = (building: CityBuilding | null, event?: ThreeEvent<PointerEvent>) => {
    if (!building || !event) {
      setHovered(null);
      return;
    }
    setHovered({
      building,
      x: event.nativeEvent.offsetX,
      y: event.nativeEvent.offsetY,
    });
  };

  const handleRangeChange = (value: number) => {
    setRangeWeeks(value);
    setWeekIndex(value - 1);
    setSelected(null);
  };

  return (
    <AppShell
      title="Code City"
      description="A module-level view of engineering activity: taller buildings mean more change, and warmer colors surface risk. No individual developer ranking."
      actions={
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setFullscreenOptionsOpen(false);
            void toggleFullscreen();
          }}
          aria-label="Enter Code City fullscreen"
        >
          <Maximize />
          Fullscreen
        </Button>
      }
    >
      <div
        ref={workspaceRef}
        className={`city-workspace space-y-5${isFullscreen ? " is-fullscreen" : ""}`}
        aria-label="Code City workspace"
        role="region"
      >
        <div className="city-presentation-bar" hidden={!isFullscreen}>
          <h2>Code City</h2>
          <Button
            variant="outline"
            className="min-h-11"
            aria-expanded={fullscreenOptionsOpen}
            aria-controls="city-options"
            onClick={() => setFullscreenOptionsOpen((open) => !open)}
          >
            <SlidersHorizontal />
            Controls & team
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            data-exit-fullscreen
            aria-label="Exit Code City fullscreen"
            onClick={() => void exitFullscreen()}
          >
            <Minimize />
            Exit fullscreen
          </Button>
        </div>
        <div
          id="city-options"
          className="city-options space-y-5"
          hidden={isFullscreen && !fullscreenOptionsOpen}
        >
          <section
            aria-label="Team explorer controls"
            className="flex flex-wrap items-center gap-3"
          >
            <div
              role="group"
              aria-label="Team view"
              className="flex rounded-lg border border-border p-1"
            >
              {(["city", "galaxy", "split"] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={mode === view}
                  onClick={() => setMode(view)}
                  className={`min-h-11 rounded-md px-4 text-sm font-semibold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${mode === view ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                >
                  {view === "split" ? "Both worlds" : view}
                </button>
              ))}
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={kidLabels}
                onChange={(event) => setKidLabels(event.target.checked)}
              />
              Kid-friendly labels
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={showMode}
                onChange={(event) => setShowMode(event.target.checked)}
              />
              Show mode
            </label>
            <button
              type="button"
              disabled
              title="Sound effects are not installed. The experience is silent."
              className="inline-flex min-h-11 items-center gap-2 px-2 text-sm text-muted-foreground"
            >
              <VolumeX size={16} />
              Sound off
            </button>
            <span className="rounded-md bg-amber-400/10 px-3 py-2 text-sm font-semibold text-amber-700 dark:text-amber-200">
              Demo data
            </span>
            {!team.loading && team.source === "local" && (
              <span className="text-xs text-muted-foreground">Using local team data</span>
            )}
            <CommandPalette
              modules={modules}
              kidLabels={kidLabels}
              onModule={(id) => {
                const building = buildings.find((item) => item.id === id);
                if (building) inspectBuilding(building);
              }}
              onView={setMode}
              onChallenge={startChallenge}
              onFeed={() => feed.setMode(feed.mode === "paused" ? "demo" : "paused")}
              onReset={resetView}
            />
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                void navigator.clipboard.writeText(window.location.href).then(
                  () => toast.success("View link copied"),
                  () => toast.error("Copy the address from your browser to share this view."),
                );
              }}
            >
              <Copy />
              Share view
            </Button>
          </section>
          <ShowModeTour
            enabled={showMode && !issueBuilding}
            reducedMotion={reducedMotion}
            logins={logins}
            onMode={setMode}
            onMember={selectMember}
            onPlaying={setTourPlaying}
            onTouring={setTouring}
            onCitizenRide={tourCitizenRide}
          />
          <WhatIfPanel
            enabled={simulation.enabled}
            paused={touring}
            kidLabels={kidLabels}
            params={simulation.params}
            onEnabled={simulation.setEnabled}
            onChange={simulation.setParams}
            onReset={simulation.reset}
          />
          {simulation.enabled && (
            <ComparisonStrip
              before={baseState.modules}
              after={simulation.predictions}
              kidLabels={kidLabels}
            />
          )}
          <ChallengesMenu
            kidLabels={kidLabels}
            completed={challenge.completed}
            onStart={startChallenge}
            onReset={challenge.reset}
          />
          {challenge.active && challenge.result && (
            <ChallengeHUD
              key={challenge.active.id}
              challenge={challenge.active}
              progress={challenge.result.progress}
              value={challenge.result.value}
              won={challenge.won}
              kidLabels={kidLabels}
              onNext={challenge.next}
            />
          )}
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-medium text-muted-foreground hover:text-foreground">
              Scene settings · metrics, date range, speed & detail
            </summary>
            {team.notice && <p className="mb-3 text-xs text-muted-foreground">{team.notice}</p>}
            <Controls
              colorMetric={colorMetric}
              heightMetric={heightMetric}
              isPlaying={isPlaying}
              lowDetail={lowDetail}
              rangeWeeks={rangeWeeks}
              speed={speed}
              onColorMetricChange={setColorMetric}
              onHeightMetricChange={setHeightMetric}
              onLowDetailChange={setLowDetail}
              onPlayPause={toggleReplay}
              onRangeWeeksChange={handleRangeChange}
              onResetCamera={resetView}
              onSpeedChange={setSpeed}
              citizensEnabled={citizensEnabled}
              citizenCount={citizenCount}
              followTour={followTour}
              onCitizensEnabled={setCitizensEnabled}
              onCitizenCount={setCitizenCount}
              onFollowTour={setFollowTour}
            />
          </details>
          <TeamRoster
            members={team.members}
            selectedLogin={selectedLogin}
            loading={team.loading}
            onSelect={selectMember}
          />
        </div>
        <div
          className={`city-main grid min-w-0 gap-4 ${selectedMember || selected ? "xl:grid-cols-[minmax(0,1fr)_320px]" : ""}`}
        >
          <section
            className="city-scene-column min-w-0 space-y-3"
            aria-label="3D Code City visualization"
          >
            <div className="flex flex-wrap items-center gap-2" aria-label="Scene controls">
              <Button
                variant="outline"
                className={isFullscreen ? "hidden" : "h-11"}
                aria-label={
                  isFullscreen ? "Exit Code City fullscreen" : "Enter Code City fullscreen"
                }
                onClick={() => {
                  setFullscreenOptionsOpen(false);
                  void toggleFullscreen();
                }}
              >
                {isFullscreen ? <Minimize /> : <Maximize />}
                {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              </Button>
              <Button variant="secondary" className="h-11" onClick={toggleReplay}>
                {isPlaying ? <Pause /> : <Play />}
                {isPlaying ? "Pause replay" : "Replay activity"}
              </Button>
              <div className="flex gap-1" role="group" aria-label="Camera controls">
                <Button
                  variant="outline"
                  className="h-11 w-11"
                  size="icon"
                  aria-label="Zoom in"
                  onClick={() => moveCamera("zoomIn")}
                >
                  <ZoomIn />
                </Button>
                <Button
                  variant="outline"
                  className="h-11 w-11"
                  size="icon"
                  aria-label="Zoom out"
                  onClick={() => moveCamera("zoomOut")}
                >
                  <ZoomOut />
                </Button>
                <Button
                  variant="outline"
                  className="h-11 w-11"
                  size="icon"
                  aria-label="Rotate left"
                  onClick={() => moveCamera("left")}
                >
                  <RotateCcw />
                </Button>
                <Button
                  variant="outline"
                  className="h-11 w-11"
                  size="icon"
                  aria-label="Rotate right"
                  onClick={() => moveCamera("right")}
                >
                  <RotateCw />
                </Button>
              </div>
              <Button variant="outline" className="h-11" onClick={resetView}>
                <Users />
                Whole team
              </Button>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={citizensEnabled}
                  onChange={(event) => setCitizensEnabled(event.target.checked)}
                />
                Citizens
              </label>
              <Button
                variant="outline"
                className="h-11"
                disabled={!citizensEnabled || reducedMotion}
                onClick={requestCitizenRide}
              >
                Follow cam
              </Button>
              <select
                aria-label="Inspect a project module"
                value={selected?.id ?? ""}
                onChange={(event) => {
                  const building = buildings.find((item) => item.id === event.target.value);
                  if (building) inspectBuilding(building);
                }}
                className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Inspect a project part…</option>
                {buildings.map((building) => (
                  <option key={building.id} value={building.id}>
                    {building.name}
                  </option>
                ))}
              </select>
            </div>
            <CitizenCard citizen={citizenDetails} onRelease={releaseCitizen} />
            <div className="city-viewport relative h-[520px] overflow-hidden rounded-xl border border-border bg-[#090d16] shadow-card sm:h-[620px]">
              <Suspense
                fallback={
                  <div className="grid h-full place-items-center text-sm text-muted-foreground">
                    Loading Code City…
                  </div>
                }
              >
                <CityScene
                  buildings={buildings}
                  hoveredId={hovered?.building.id ?? null}
                  lowDetail={lowDetail}
                  reducedMotion={reducedMotion}
                  resetKey={resetKey}
                  selectedId={selected?.id ?? null}
                  onHover={handleHover}
                  onSelect={inspectBuilding}
                  cameraCommand={cameraCommand}
                  members={team.members}
                  mode={mode}
                  weekIndex={absoluteWeek}
                  selectedLogin={selectedLogin}
                  onMemberSelect={selectMember}
                  isPlaying={isPlaying}
                  celebration={celebration}
                  flowSpeed={flowSpeed}
                  sceneEvents={sceneEvents}
                  citizensEnabled={citizensEnabled}
                  citizenDefinitions={citizenDefinitions}
                  citizenFollowId={citizenFollowId}
                  citizenReviewers={citizenReviewers}
                  onCitizenSelect={pickCitizen}
                  onCitizenInfo={setCitizenDetails}
                  onReleaseCitizen={releaseCitizen}
                />
              </Suspense>
              {hovered && <Tooltip building={hovered.building} x={hovered.x} y={hovered.y} />}
              <div className="pointer-events-none absolute inset-x-5 top-5 text-white">
                <h2
                  className={`${showMode ? "text-4xl sm:text-5xl" : "text-2xl"} font-semibold drop-shadow-lg`}
                >
                  {selectedMember?.displayName ??
                    (mode === "galaxy" ? "Meet our universe" : "Built together")}
                </h2>
                <p className="mt-2 max-w-sm text-sm text-slate-200 drop-shadow-lg">
                  {mode === "galaxy"
                    ? "Each planet is a teammate. Trails connect shared project parts."
                    : citizensEnabled
                      ? "Tap a citizen or choose a builder to walk alongside them."
                      : "Little robots are our builders. Choose one to follow their story."}
                </p>
                {celebration && (
                  <p
                    role="status"
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-300 px-4 py-3 text-lg font-semibold text-amber-950"
                  >
                    <Award />
                    {celebration.label} · Demo
                  </p>
                )}
              </div>
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-end justify-between gap-4">
                {simulation.enabled ? (
                  <span className="rounded-md bg-black/70 px-3 py-2 text-xs text-white">
                    Simulation · Height: throughput · Color: problem density
                  </span>
                ) : mode !== "galaxy" ? (
                  <Legend colorMetric={colorMetric} />
                ) : (
                  <span className="text-xs text-white">
                    Bigger planet = more activity · Demo data
                  </span>
                )}
                <span className="rounded-md border border-white/10 bg-black/30 px-2 py-1 font-mono text-[10px] text-white/60">
                  week {weekIndex + 1} / {rangeWeeks}
                </span>
              </div>
            </div>
            <p className="city-scene-help text-xs text-muted-foreground">
              Drag to orbit · Scroll or pinch to zoom · Click a building or robot to explore. Use
              the module picker for keyboard access.
            </p>
            <label className="city-replay block text-sm">
              Replay week · {data.weeks[absoluteWeek]}
              <input
                aria-label="Replay week"
                type="range"
                min={0}
                max={rangeWeeks - 1}
                value={weekIndex}
                onChange={(event) => setWeekIndex(Number(event.target.value))}
                className="mt-2 h-11 w-full accent-primary"
              />
            </label>
            <details className="city-citizen-options" open={!isFullscreen}>
              <summary className="city-collapse-label">Citizens & visitors</summary>
              <CitizenPicker
                definitions={citizenDefinitions}
                selectedId={citizenFollowId}
                enabled={citizensEnabled}
                onEnable={setCitizensEnabled}
                onPick={pickCitizen}
                onRide={requestCitizenRide}
                visitorsCount={visitors.length}
                onAdd={(visitor) =>
                  setVisitors((current) => (current.length < 10 ? [...current, visitor] : current))
                }
              />
              {citizensEnabled && (
                <p className="text-xs text-muted-foreground">
                  {townCount} neighbors ·{" "}
                  {citizenDefinitions.filter((citizen) => citizen.kind === "team").length} real team
                  members · {visitors.length} session visitors
                  {lowDetail ? " · Low detail: eight neighbors, no name tags" : ""}
                  {reducedMotion ? " · Reduced motion: citizens stand still" : ""}
                </p>
              )}
              {selectedLogin && (
                <Button variant="outline" className="h-11" onClick={resetView}>
                  <Users />
                  Show the whole team
                </Button>
              )}
            </details>
          </section>
          {(selectedMember || selected) && (
            <div className="city-inspector min-w-0 space-y-4">
              {selectedMember && (
                <MemberPanel
                  member={selectedMember}
                  kidLabels={kidLabels}
                  startIndex={data.weeks.length - rangeWeeks}
                  endIndex={absoluteWeek}
                />
              )}
              {selected && (
                <>
                  <HotspotDetail
                    building={selected}
                    kidLabels={kidLabels}
                    onCreate={() => setIssueBuilding(selected)}
                  />
                  <DetailPanel
                    building={selected}
                    onClose={() => {
                      setSelected(null);
                      patch({ module: "" });
                    }}
                  />
                </>
              )}
            </div>
          )}
        </div>
        <details className="city-activity-options" open={!isFullscreen}>
          <summary className="city-collapse-label">Activity feed</summary>
          <EventFeed
            events={feed.events}
            mode={feed.mode}
            status={feed.status}
            onMode={feed.setMode}
            kidLabels={kidLabels}
          />
        </details>
        <CreateIssueDialog
          building={issueBuilding}
          members={team.members}
          kidLabels={kidLabels}
          onClose={() => setIssueBuilding(null)}
          onSuccess={onIssueSuccess}
        />
      </div>
    </AppShell>
  );
}
