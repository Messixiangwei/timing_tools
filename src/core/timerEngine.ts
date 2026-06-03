import { sortStagesForMode, type AppSettings, type StageRule } from "./timerSettings";

export type TimerStatus = "idle" | "running" | "paused" | "ended";

export type TimerState = {
  status: TimerStatus;
  elapsedSeconds: number;
  remainingSeconds: number;
  activeStageIndex: number;
  roundNumber: number;
  acknowledgedWarningSeconds: number[];
  endedAcknowledged: boolean;
};

export type TimerAction =
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "reset" }
  | { type: "zero" }
  | { type: "nextRound" }
  | { type: "tick"; seconds: number }
  | { type: "acknowledgeWarning"; warningSecond: number }
  | { type: "acknowledgeEnded" };

export type TimerSnapshot = {
  displaySeconds: number;
  newWarningSeconds: number[];
  shouldShowEndedAlert: boolean;
};

export function createInitialTimerState(settings: AppSettings, roundNumber = 1): TimerState {
  return {
    status: "idle",
    elapsedSeconds: 0,
    remainingSeconds: settings.totalSeconds,
    activeStageIndex: 0,
    roundNumber,
    acknowledgedWarningSeconds: [],
    endedAcknowledged: false
  };
}

export function timerReducer(state: TimerState, action: TimerAction, settings: AppSettings): TimerState {
  switch (action.type) {
    case "start":
      return state.status === "idle" || state.status === "ended"
        ? { ...createInitialTimerState(settings, state.roundNumber), status: "running" }
        : state;
    case "pause":
      return state.status === "running" ? { ...state, status: "paused" } : state;
    case "resume":
      return state.status === "paused" ? { ...state, status: "running" } : state;
    case "reset":
      return createInitialTimerState(settings, state.roundNumber);
    case "zero":
      return finalizeState({ ...state, elapsedSeconds: settings.totalSeconds, remainingSeconds: 0, status: "ended" }, settings);
    case "nextRound":
      return createInitialTimerState(settings, state.roundNumber + 1);
    case "tick":
      return tick(state, action.seconds, settings);
    case "acknowledgeWarning":
      return state.acknowledgedWarningSeconds.includes(action.warningSecond)
        ? state
        : {
            ...state,
            acknowledgedWarningSeconds: [...state.acknowledgedWarningSeconds, action.warningSecond]
          };
    case "acknowledgeEnded":
      return { ...state, endedAcknowledged: true };
    default:
      return state;
  }
}

export function getActiveStage(state: TimerState, settings: AppSettings): StageRule {
  const stages = sortStagesForMode(settings.stages, settings.mode);
  return stages[state.activeStageIndex] ?? stages[0];
}

export function getTimerSnapshot(state: TimerState, settings: AppSettings): TimerSnapshot {
  const newWarningSeconds =
    settings.mode === "countdown" && state.status === "running"
      ? settings.warningSeconds
          .filter((warningSecond) => state.remainingSeconds <= warningSecond)
          .filter((warningSecond) => !state.acknowledgedWarningSeconds.includes(warningSecond))
      : [];

  return {
    displaySeconds: settings.mode === "countdown" ? state.remainingSeconds : state.elapsedSeconds,
    newWarningSeconds,
    shouldShowEndedAlert: state.status === "ended" && !state.endedAcknowledged
  };
}

function tick(state: TimerState, rawSeconds: number, settings: AppSettings): TimerState {
  if (state.status !== "running") {
    return state;
  }

  const seconds = Math.max(0, Math.floor(rawSeconds));
  const elapsedSeconds = Math.min(settings.totalSeconds, state.elapsedSeconds + seconds);
  const remainingSeconds = Math.max(0, settings.totalSeconds - elapsedSeconds);
  const status = settings.mode === "countdown" && remainingSeconds === 0 ? "ended" : "running";

  return finalizeState({ ...state, elapsedSeconds, remainingSeconds, status }, settings);
}

function finalizeState(state: TimerState, settings: AppSettings): TimerState {
  return {
    ...state,
    activeStageIndex: getActiveStageIndex(state, settings)
  };
}

function getActiveStageIndex(state: TimerState, settings: AppSettings): number {
  const stages = sortStagesForMode(settings.stages, settings.mode);
  const clockSeconds = settings.mode === "countdown" ? state.remainingSeconds : state.elapsedSeconds;
  const index = stages.reduce((activeIndex, stage, currentIndex) => {
    const stageReached =
      settings.mode === "countdown" ? stage.triggerSeconds >= clockSeconds : stage.triggerSeconds <= clockSeconds;
    return stageReached ? currentIndex : activeIndex;
  }, 0);

  return Math.max(0, index);
}
