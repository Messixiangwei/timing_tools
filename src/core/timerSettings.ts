export type TimerMode = "countdown" | "countup";

export type StageRule = {
  id: string;
  name: string;
  triggerSeconds: number;
  currentLabel: string;
  nextLabel: string;
};

export type AppSettings = {
  version: 1;
  roomName: string;
  totalSeconds: number;
  peopleCount: number;
  mode: TimerMode;
  warningSeconds: number[];
  stages: StageRule[];
  display: {
    fontScale: number;
    fullscreenOptimized: boolean;
  };
  alerts: {
    soundEnabled: boolean;
    flashEnabled: boolean;
    popupEnabled: boolean;
    vibrationEnabled: boolean;
  };
};

export const defaultSettings: AppSettings = {
  version: 1,
  roomName: "M · 酒馆红桌",
  totalSeconds: 30 * 60,
  peopleCount: 16,
  mode: "countdown",
  warningSeconds: [30, 10],
  stages: [
    { id: "stage-1", name: "第1阶段", triggerSeconds: 30 * 60, currentLabel: "80 / 100", nextLabel: "100 / 150" },
    { id: "stage-2", name: "第2阶段", triggerSeconds: 20 * 60, currentLabel: "100 / 150", nextLabel: "150 / 200" },
    { id: "stage-3", name: "第3阶段", triggerSeconds: 10 * 60, currentLabel: "150 / 200", nextLabel: "200 / 300" },
    { id: "stage-4", name: "第4阶段", triggerSeconds: 0, currentLabel: "200 / 300", nextLabel: "持续 200 / 300" }
  ],
  display: {
    fontScale: 1,
    fullscreenOptimized: true
  },
  alerts: {
    soundEnabled: true,
    flashEnabled: true,
    popupEnabled: true,
    vibrationEnabled: true
  }
};

export function normalizeSettings(input: Partial<AppSettings> | null | undefined): AppSettings {
  if (!input) {
    return defaultSettings;
  }
  const mode = input.mode ?? defaultSettings.mode;
  const stages = input.stages?.length ? migrateLegacyStages(input.stages, input.totalSeconds ?? defaultSettings.totalSeconds, mode) : defaultSettings.stages;

  return {
    ...defaultSettings,
    ...input,
    warningSeconds: input.warningSeconds?.length ? normalizeWarningSeconds(input.warningSeconds) : defaultSettings.warningSeconds,
    stages: sortStagesForMode(stages, mode),
    display: {
      ...defaultSettings.display,
      ...input.display
    },
    alerts: {
      ...defaultSettings.alerts,
      ...input.alerts
    }
  };
}

function migrateLegacyStages(stages: StageRule[], totalSeconds: number, mode: TimerMode): StageRule[] {
  const isLegacyCountdownOrder =
    mode === "countdown" &&
    stages.length > 1 &&
    stages.every((stage, index) => index === 0 || stage.triggerSeconds >= stages[index - 1].triggerSeconds) &&
    stages[0]?.triggerSeconds === 0 &&
    stages[stages.length - 1]?.triggerSeconds === totalSeconds;

  return isLegacyCountdownOrder ? redistributeStageTimes(stages, totalSeconds, mode) : stages;
}

export function normalizeWarningSeconds(warningSeconds: number[]): number[] {
  return [...new Set(warningSeconds.map((item) => Math.floor(item)).filter((item) => Number.isFinite(item) && item > 0))].sort(
    (left, right) => right - left
  );
}

export function sortStagesForMode(stages: StageRule[], mode: TimerMode): StageRule[] {
  return [...stages].sort((left, right) =>
    mode === "countdown" ? right.triggerSeconds - left.triggerSeconds : left.triggerSeconds - right.triggerSeconds
  );
}

export function redistributeStageTimes(stages: StageRule[], totalSeconds: number, mode: TimerMode = "countup"): StageRule[] {
  const normalizedTotal = Math.max(1, Math.floor(totalSeconds));
  if (stages.length <= 1) {
    return stages.map((stage) => ({ ...stage, triggerSeconds: mode === "countdown" ? normalizedTotal : 0 }));
  }

  const lastIndex = stages.length - 1;
  const redistributed = stages.map((stage, index) => {
    const ascendingSeconds = Math.round((normalizedTotal * index) / lastIndex);
    return {
      ...stage,
      triggerSeconds: mode === "countdown" ? normalizedTotal - ascendingSeconds : ascendingSeconds
    };
  });

  return sortStagesForMode(redistributed, mode);
}

export function addStageRule(stages: StageRule[], totalSeconds: number, mode: TimerMode = "countup"): StageRule[] {
  const nextIndex = stages.length + 1;
  const previousLastStage = stages[stages.length - 1];
  const nextStages = [
    ...stages,
    {
      id: `stage-${Date.now()}-${nextIndex}`,
      name: `第${nextIndex}阶段`,
      triggerSeconds: totalSeconds,
      currentLabel: previousLastStage?.nextLabel ?? "新阶段",
      nextLabel: "下一阶段"
    }
  ];

  return redistributeStageTimes(nextStages, totalSeconds, mode);
}

export function removeStageRule(stages: StageRule[], stageId: string, totalSeconds: number, mode: TimerMode = "countup"): StageRule[] {
  if (stages.length <= 1) {
    return stages;
  }

  return redistributeStageTimes(stages.filter((stage) => stage.id !== stageId), totalSeconds, mode);
}

export function isPeopleOnlySettingsChange(previous: AppSettings, next: AppSettings): boolean {
  const { peopleCount: _previousPeopleCount, ...previousRest } = previous;
  const { peopleCount: _nextPeopleCount, ...nextRest } = next;

  return previous.peopleCount !== next.peopleCount && JSON.stringify(previousRest) === JSON.stringify(nextRest);
}
