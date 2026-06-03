import { describe, expect, it } from "vitest";
import {
  createInitialTimerState,
  getActiveStage,
  getTimerSnapshot,
  timerReducer
} from "./timerEngine";
import {
  addStageRule,
  defaultSettings,
  isPeopleOnlySettingsChange,
  normalizeWarningSeconds,
  redistributeStageTimes,
  removeStageRule,
  sortStagesForMode
} from "./timerSettings";

describe("timer engine", () => {
  it("counts down, pauses, resumes, and ends at zero", () => {
    let state = createInitialTimerState({ ...defaultSettings, totalSeconds: 3 });

    state = timerReducer(state, { type: "start" }, { ...defaultSettings, totalSeconds: 3 });
    state = timerReducer(state, { type: "tick", seconds: 1 }, { ...defaultSettings, totalSeconds: 3 });
    expect(state.remainingSeconds).toBe(2);

    state = timerReducer(state, { type: "pause" }, { ...defaultSettings, totalSeconds: 3 });
    state = timerReducer(state, { type: "tick", seconds: 1 }, { ...defaultSettings, totalSeconds: 3 });
    expect(state.remainingSeconds).toBe(2);

    state = timerReducer(state, { type: "resume" }, { ...defaultSettings, totalSeconds: 3 });
    state = timerReducer(state, { type: "tick", seconds: 2 }, { ...defaultSettings, totalSeconds: 3 });
    expect(state.remainingSeconds).toBe(0);
    expect(state.status).toBe("ended");
  });

  it("counts upward when mode is countup", () => {
    const settings = { ...defaultSettings, mode: "countup" as const, totalSeconds: 30 };
    let state = createInitialTimerState(settings);

    state = timerReducer(state, { type: "start" }, settings);
    state = timerReducer(state, { type: "tick", seconds: 5 }, settings);

    expect(state.elapsedSeconds).toBe(5);
    expect(state.remainingSeconds).toBe(25);
    expect(state.status).toBe("running");
  });

  it("switches countup stages from elapsed time", () => {
    const settings = {
      ...defaultSettings,
      mode: "countup" as const,
      totalSeconds: 1800,
      stages: [
        { id: "stage-1", name: "第1阶段", triggerSeconds: 0, currentLabel: "80 / 100", nextLabel: "100 / 150" },
        { id: "stage-2", name: "第2阶段", triggerSeconds: 900, currentLabel: "100 / 150", nextLabel: "150 / 200" }
      ]
    };
    let state = createInitialTimerState(settings);

    state = timerReducer(state, { type: "start" }, settings);
    state = timerReducer(state, { type: "tick", seconds: 900 }, settings);

    expect(getActiveStage(state, settings).currentLabel).toBe("100 / 150");
    expect(state.activeStageIndex).toBe(1);
  });

  it("switches countdown stages from remaining time in descending order", () => {
    const settings = {
      ...defaultSettings,
      mode: "countdown" as const,
      totalSeconds: 300,
      stages: [
        { id: "stage-3", name: "第3阶段", triggerSeconds: 120, currentLabel: "150 / 200", nextLabel: "200 / 300" },
        { id: "stage-1", name: "第1阶段", triggerSeconds: 240, currentLabel: "80 / 100", nextLabel: "100 / 150" },
        { id: "stage-2", name: "第2阶段", triggerSeconds: 180, currentLabel: "100 / 150", nextLabel: "150 / 200" }
      ]
    };
    let state = createInitialTimerState(settings);

    state = timerReducer(state, { type: "start" }, settings);
    state = timerReducer(state, { type: "tick", seconds: 121 }, settings);

    expect(sortStagesForMode(settings.stages, "countdown").map((stage) => stage.triggerSeconds)).toEqual([240, 180, 120]);
    expect(getActiveStage(state, settings).currentLabel).toBe("100 / 150");
    expect(state.activeStageIndex).toBe(1);
  });

  it("reports warning thresholds once", () => {
    const settings = { ...defaultSettings, totalSeconds: 35, warningSeconds: [30, 10] };
    let state = createInitialTimerState(settings);

    state = timerReducer(state, { type: "start" }, settings);
    state = timerReducer(state, { type: "tick", seconds: 5 }, settings);
    expect(getTimerSnapshot(state, settings).newWarningSeconds).toEqual([30]);

    state = timerReducer(state, { type: "acknowledgeWarning", warningSecond: 30 }, settings);
    expect(getTimerSnapshot(state, settings).newWarningSeconds).toEqual([]);
  });

  it("supports reset, zero, and next round controls", () => {
    let state = createInitialTimerState(defaultSettings);

    state = timerReducer(state, { type: "start" }, defaultSettings);
    state = timerReducer(state, { type: "tick", seconds: 12 }, defaultSettings);
    state = timerReducer(state, { type: "zero" }, defaultSettings);
    expect(state.status).toBe("ended");
    expect(state.remainingSeconds).toBe(0);

    state = timerReducer(state, { type: "nextRound" }, defaultSettings);
    expect(state.roundNumber).toBe(2);
    expect(state.status).toBe("idle");

    state = timerReducer(state, { type: "start" }, defaultSettings);
    state = timerReducer(state, { type: "tick", seconds: 10 }, defaultSettings);
    state = timerReducer(state, { type: "reset" }, defaultSettings);
    expect(state.roundNumber).toBe(2);
    expect(state.remainingSeconds).toBe(defaultSettings.totalSeconds);
  });
});

describe("timer settings helpers", () => {
  it("redistributes stage times across the total duration", () => {
    const stages = redistributeStageTimes(defaultSettings.stages, 60, "countup");

    expect(stages.map((stage) => stage.triggerSeconds)).toEqual([0, 20, 40, 60]);

    const countdownStages = redistributeStageTimes(defaultSettings.stages, 60, "countdown");
    expect(countdownStages.map((stage) => stage.triggerSeconds)).toEqual([60, 40, 20, 0]);
  });

  it("adds and removes editable stages while keeping stage times evenly distributed", () => {
    const added = addStageRule(defaultSettings.stages, 120, "countup");
    expect(added).toHaveLength(5);
    expect(added.map((stage) => stage.triggerSeconds)).toEqual([0, 30, 60, 90, 120]);

    const removed = removeStageRule(added, added[1].id, 120, "countup");
    expect(removed).toHaveLength(4);
    expect(removed.map((stage) => stage.triggerSeconds)).toEqual([0, 40, 80, 120]);
  });

  it("normalizes multiple warning thresholds", () => {
    expect(normalizeWarningSeconds([10, 30, 10, 0, Number.NaN, 60])).toEqual([60, 30, 10]);
  });

  it("detects people-only settings changes for live editing", () => {
    expect(isPeopleOnlySettingsChange(defaultSettings, { ...defaultSettings, peopleCount: 18 })).toBe(true);
    expect(isPeopleOnlySettingsChange(defaultSettings, { ...defaultSettings, roomName: "新桌", peopleCount: 18 })).toBe(false);
  });
});
