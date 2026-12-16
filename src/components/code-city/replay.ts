export type ReplayState = {
  manual: boolean;
  tour: boolean;
};

export type ReplayAction = { type: "toggle" } | { type: "tour"; playing: boolean };

export const initialReplayState: ReplayState = { manual: false, tour: false };

export function replayIsPlaying(state: ReplayState): boolean {
  return state.manual || state.tour;
}

export function replayReducer(state: ReplayState, action: ReplayAction): ReplayState {
  if (action.type === "tour") {
    return state.tour === action.playing ? state : { ...state, tour: action.playing };
  }
  // The explicit replay control takes ownership, including pausing an active tour.
  return { manual: !replayIsPlaying(state), tour: false };
}
