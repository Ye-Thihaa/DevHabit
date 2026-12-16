import { describe, expect, it } from "vitest";

import { initialReplayState, replayIsPlaying, replayReducer } from "./replay";

describe("replay ownership", () => {
  it("keeps manual replay running when pointer movement pauses the idle tour", () => {
    const playing = replayReducer(initialReplayState, { type: "toggle" });
    const afterPointerMove = replayReducer(playing, { type: "tour", playing: false });
    expect(replayIsPlaying(afterPointerMove)).toBe(true);
    expect(afterPointerMove.manual).toBe(true);
  });

  it("preserves manual replay after the automatic tour starts and is interrupted", () => {
    const manual = replayReducer(initialReplayState, { type: "toggle" });
    const touring = replayReducer(manual, { type: "tour", playing: true });
    const interrupted = replayReducer(touring, { type: "tour", playing: false });
    expect(replayIsPlaying(interrupted)).toBe(true);
  });

  it("stops tour-only replay when the visitor interacts", () => {
    const touring = replayReducer(initialReplayState, { type: "tour", playing: true });
    expect(replayIsPlaying(touring)).toBe(true);
    expect(replayIsPlaying(replayReducer(touring, { type: "tour", playing: false }))).toBe(false);
  });

  it("lets the explicit replay control pause either playback source", () => {
    for (const state of [
      { manual: true, tour: false },
      { manual: false, tour: true },
      { manual: true, tour: true },
    ]) {
      expect(replayIsPlaying(replayReducer(state, { type: "toggle" }))).toBe(false);
    }
  });

  it("stays paused after subsequent pointer movements until replay is started again", () => {
    const playing = replayReducer(initialReplayState, { type: "toggle" });
    const paused = replayReducer(playing, { type: "toggle" });
    const afterPointerMove = replayReducer(paused, { type: "tour", playing: false });
    expect(replayIsPlaying(afterPointerMove)).toBe(false);
    expect(replayIsPlaying(replayReducer(afterPointerMove, { type: "toggle" }))).toBe(true);
  });
});
