import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  Check,
  CirclePause,
  CirclePlay,
  Plus,
  RotateCcw,
  Settings,
  SkipForward,
  TimerReset,
  Trash2
} from "lucide-react";
import {
  createInitialTimerState,
  getActiveStage,
  getTimerSnapshot,
  timerReducer,
  type TimerAction
} from "./core/timerEngine";
import {
  addStageRule,
  defaultSettings,
  isPeopleOnlySettingsChange,
  normalizeSettings,
  normalizeWarningSeconds,
  redistributeStageTimes,
  removeStageRule,
  sortStagesForMode,
  type AppSettings,
  type StageRule
} from "./core/timerSettings";
import { useAlertEffects } from "./hooks/useAlertEffects";
import { loadSettings, saveSettings } from "./storage/settingsStore";
import { formatClock } from "./utils/formatTime";
import "./styles.css";

function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [state, setTimerState] = useState(() => createInitialTimerState(settings));
  const alerts = useAlertEffects(settings);
  const snapshot = useMemo(() => getTimerSnapshot(state, settings), [state, settings]);
  const activeStage = getActiveStage(state, settings);
  const orderedStages = useMemo(() => sortStagesForMode(settings.stages, settings.mode), [settings.mode, settings.stages]);
  const displayClass = state.status === "ended" ? "danger" : snapshot.displaySeconds <= 30 ? "warning" : "";
  const timerActive = state.status === "running" || state.status === "paused";

  const dispatch = (action: TimerAction) => {
    setTimerState((currentState) => timerReducer(currentState, action, settings));
  };

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (state.status !== "running") {
      return;
    }

    const id = window.setInterval(() => {
      dispatch({ type: "tick", seconds: 1 });
    }, 1000);

    return () => window.clearInterval(id);
  }, [state.status]);

  useEffect(() => {
    snapshot.newWarningSeconds.forEach((warningSecond) => {
      alerts.playWarning();
      alerts.vibrate(120);
      dispatch({ type: "acknowledgeWarning", warningSecond });
      if (settings.alerts.flashEnabled) {
        setFlash(true);
        window.setTimeout(() => setFlash(false), 900);
      }
    });
  }, [alerts, settings.alerts.flashEnabled, snapshot.newWarningSeconds]);

  useEffect(() => {
    if (snapshot.shouldShowEndedAlert) {
      alerts.playEnded();
      alerts.vibrate([180, 80, 180]);
      if (settings.alerts.flashEnabled) {
        setFlash(true);
      }
    }
  }, [alerts, settings.alerts.flashEnabled, snapshot.shouldShowEndedAlert]);

  const updateSettings = (next: AppSettings) => {
    const normalized = normalizeSettings(next);
    const preserveTimer = isPeopleOnlySettingsChange(settings, normalized);
    setSettings(normalized);
    if (!preserveTimer) {
      setTimerState((currentState) => createInitialTimerState(normalized, currentState.roundNumber));
    }
  };

  return (
    <main className={`app-shell ${timerActive ? "timer-active" : ""} ${flash ? "flash" : ""}`} style={{ "--font-scale": settings.display.fontScale } as CSSProperties}>
      <section className="timer-stage">
        <header className="topbar">
          <div className="brand-logo">
            <div className="brand-mark">T</div>
            <span>PANDORA</span>
          </div>
          <h1 className="stage-title">{settings.roomName}</h1>
          <div className="clock-block">
            <span>北京时间</span>
            <strong>{now.toLocaleTimeString("zh-CN", { hour12: false })}</strong>
          </div>
        </header>

        <div className="hero-grid">
          <aside className="people-panel">
            <span>总人数</span>
            <strong>{settings.peopleCount}</strong>
            <small>第 {state.roundNumber} 回合</small>
          </aside>

          <section className="countdown-zone">
            <div className={`main-time ${displayClass}`}>{formatClock(snapshot.displaySeconds)}</div>
            <div className="current-stage-count">{activeStage.currentLabel}</div>
          </section>

          <aside className="next-stage-panel">
            <span>下一阶段</span>
            <strong>{activeStage.nextLabel}</strong>
          </aside>
        </div>

        <div className="table-visual" aria-hidden="true">
          <div className="table-ring">
            <div className="table-felt" />
          </div>
        </div>

        <div className="slogan">专注计时，让竞技更专业</div>

        <footer className="control-bar">
          {state.status === "running" ? (
            <IconButton icon={<CirclePause />} label="暂停" onClick={() => dispatch({ type: "pause" })} />
          ) : (
            <IconButton icon={<CirclePlay />} label={state.status === "paused" ? "继续" : "开始"} onClick={() => dispatch(state.status === "paused" ? { type: "resume" } : { type: "start" })} />
          )}
          <IconButton icon={<RotateCcw />} label="重置" onClick={() => dispatch({ type: "reset" })} />
          <IconButton icon={<TimerReset />} label="归零" onClick={() => dispatch({ type: "zero" })} />
          <IconButton icon={<SkipForward />} label="下一回合" onClick={() => dispatch({ type: "nextRound" })} />
          <IconButton icon={<Settings />} label="设置" onClick={() => setSettingsOpen(true)} />
        </footer>
      </section>

      {!timerActive && (
        <aside className="side-info">
          <InfoCard title="阶段规则">
            {orderedStages.map((stage) => (
              <div className="stage-row" key={stage.id}>
                <span>{formatClock(stage.triggerSeconds)}</span>
                <strong>{stage.currentLabel}</strong>
              </div>
            ))}
          </InfoCard>
          <InfoCard title="提醒">
            {settings.warningSeconds.map((warningSecond) => (
              <div className="alert-pill" key={warningSecond}>{formatClock(warningSecond)} 预警</div>
            ))}
          </InfoCard>
        </aside>
      )}

      {settingsOpen && (
        <SettingsDialog
          settings={settings}
          timerActive={timerActive}
          onClose={() => setSettingsOpen(false)}
          onSave={(nextSettings) => {
            updateSettings(nextSettings);
            setSettingsOpen(false);
          }}
        />
      )}

      {snapshot.shouldShowEndedAlert && settings.alerts.popupEnabled && (
        <div className="modal-backdrop">
          <section className="end-modal">
            <h2>本局时间已结束</h2>
            <p>请确认阶段状态并进入下一回合。</p>
            <button className="primary-button" onClick={() => dispatch({ type: "acknowledgeEnded" })}>
              <Check size={18} /> 确定
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

type IconButtonProps = {
  icon: ReactNode;
  label: string;
  onClick: () => void;
};

function IconButton({ icon, label, onClick }: IconButtonProps) {
  return (
    <button className="icon-button" onClick={onClick} title={label}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="info-card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function SettingsDialog({
  settings,
  onClose,
  onSave,
  timerActive
}: {
  settings: AppSettings;
  timerActive: boolean;
  onClose: () => void;
  onSave: (settings: AppSettings) => void;
}) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [newWarningSeconds, setNewWarningSeconds] = useState(30);
  const settingsLocked = timerActive;
  const orderedDraftStages = useMemo(() => sortStagesForMode(draft.stages, draft.mode), [draft.mode, draft.stages]);

  const updateTotalSeconds = (totalSeconds: number) => {
    setDraft((current) => ({
      ...current,
      totalSeconds,
      stages: redistributeStageTimes(current.stages, totalSeconds, current.mode)
    }));
  };

  const updateStage = (stageId: string, patch: Partial<StageRule>) => {
    setDraft((current) => ({
      ...current,
      stages: sortStagesForMode(current.stages.map((stage) => (stage.id === stageId ? { ...stage, ...patch } : stage)), current.mode)
    }));
  };

  if (settingsLocked) {
    return (
      <aside className="operator-settings-panel">
        <header className="settings-header">
          <h2>现场人数</h2>
          <button className="ghost-button" onClick={onClose}>关闭</button>
        </header>
        <label className="operator-count-field">
          总人数
          <input type="number" min="1" value={draft.peopleCount} onChange={(event) => setDraft({ ...draft, peopleCount: Number(event.target.value) })} />
        </label>
        <button className="primary-button" onClick={() => onSave(draft)}><Check size={18} /> 保存人数</button>
      </aside>
    );
  }

  return (
    <div className="modal-backdrop">
      <section className="settings-modal">
        <header className="settings-header">
          <h2>设置</h2>
          {settingsLocked && <span className="settings-lock-note">计时进行中，仅可修改人数</span>}
          <button className="ghost-button" onClick={onClose}>关闭</button>
        </header>

        <div className="settings-grid">
          <label>
            房间/桌号
            <input disabled={settingsLocked} value={draft.roomName} onChange={(event) => setDraft({ ...draft, roomName: event.target.value })} />
          </label>
          <label>
            总时长
            <DurationInput disabled={settingsLocked} value={draft.totalSeconds} onChange={updateTotalSeconds} />
          </label>
          <label>
            总人数
            <input type="number" min="1" value={draft.peopleCount} onChange={(event) => setDraft({ ...draft, peopleCount: Number(event.target.value) })} />
          </label>
          <label>
            计时模式
            <select
              disabled={settingsLocked}
              value={draft.mode}
              onChange={(event) =>
                setDraft((current) => {
                  const mode = event.target.value as AppSettings["mode"];
                  return {
                    ...current,
                    mode,
                    stages: redistributeStageTimes(current.stages, current.totalSeconds, mode)
                  };
                })
              }
            >
              <option value="countdown">倒计时</option>
              <option value="countup">正计时</option>
            </select>
          </label>
          <label>
            大屏字号
            <input
              disabled={settingsLocked}
              type="range"
              min="0.8"
              max="1.6"
              step="0.1"
              value={draft.display.fontScale}
              onChange={(event) => setDraft({ ...draft, display: { ...draft.display, fontScale: Number(event.target.value) } })}
            />
          </label>
        </div>

        <div className="toggle-grid">
          <label><input disabled={settingsLocked} type="checkbox" checked={draft.alerts.soundEnabled} onChange={(event) => setDraft({ ...draft, alerts: { ...draft.alerts, soundEnabled: event.target.checked } })} /> 声音</label>
          <label><input disabled={settingsLocked} type="checkbox" checked={draft.alerts.flashEnabled} onChange={(event) => setDraft({ ...draft, alerts: { ...draft.alerts, flashEnabled: event.target.checked } })} /> 闪烁</label>
          <label><input disabled={settingsLocked} type="checkbox" checked={draft.alerts.popupEnabled} onChange={(event) => setDraft({ ...draft, alerts: { ...draft.alerts, popupEnabled: event.target.checked } })} /> 弹窗</label>
          <label><input disabled={settingsLocked} type="checkbox" checked={draft.alerts.vibrationEnabled} onChange={(event) => setDraft({ ...draft, alerts: { ...draft.alerts, vibrationEnabled: event.target.checked } })} /> 震动兼容</label>
        </div>

        <section className="warning-editor">
          <h3>预警时间</h3>
          <div className="warning-list">
            {draft.warningSeconds.map((warningSecond) => (
              <div className="warning-row" key={warningSecond}>
                <DurationInput
                  disabled={settingsLocked}
                  value={warningSecond}
                  onChange={(nextSeconds) =>
                    setDraft((current) => ({
                      ...current,
                      warningSeconds: normalizeWarningSeconds(current.warningSeconds.map((item) => (item === warningSecond ? nextSeconds : item)))
                    }))
                  }
                />
                <button
                  className="small-icon-button"
                  disabled={settingsLocked || draft.warningSeconds.length <= 1}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      warningSeconds: normalizeWarningSeconds(current.warningSeconds.filter((item) => item !== warningSecond))
                    }))
                  }
                  title="删除预警"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
          <div className="add-row">
            <DurationInput disabled={settingsLocked} value={newWarningSeconds} onChange={setNewWarningSeconds} />
            <button
              className="ghost-button"
              disabled={settingsLocked}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  warningSeconds: normalizeWarningSeconds([...current.warningSeconds, newWarningSeconds])
                }))
              }
            >
              <Plus size={16} /> 新增预警
            </button>
          </div>
        </section>

        <section className="stage-editor">
          <h3>阶段规则</h3>
          {orderedDraftStages.map((stage) => (
            <div className="stage-edit-row" key={stage.id}>
              <input disabled={settingsLocked} value={stage.name} onChange={(event) => updateStage(stage.id, { name: event.target.value })} />
              <DurationInput disabled={settingsLocked} value={stage.triggerSeconds} onChange={(triggerSeconds) => updateStage(stage.id, { triggerSeconds })} />
              <input disabled={settingsLocked} value={stage.currentLabel} onChange={(event) => updateStage(stage.id, { currentLabel: event.target.value })} />
              <input disabled={settingsLocked} value={stage.nextLabel} onChange={(event) => updateStage(stage.id, { nextLabel: event.target.value })} />
              <button
                className="small-icon-button"
                disabled={settingsLocked || draft.stages.length <= 1}
                onClick={() => setDraft((current) => ({ ...current, stages: removeStageRule(current.stages, stage.id, current.totalSeconds, current.mode) }))}
                title="删除阶段"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <button
            className="ghost-button add-stage-button"
            disabled={settingsLocked}
            onClick={() => setDraft((current) => ({ ...current, stages: addStageRule(current.stages, current.totalSeconds, current.mode) }))}
          >
            <Plus size={16} /> 新增阶段
          </button>
        </section>

        <footer className="settings-actions">
          <button className="ghost-button" disabled={settingsLocked} onClick={() => setDraft(defaultSettings)}>恢复默认</button>
          <button className="primary-button" onClick={() => onSave(draft)}><Check size={18} /> 保存设置</button>
        </footer>
      </section>
    </div>
  );
}

function DurationInput({
  value,
  disabled,
  onChange
}: {
  value: number;
  disabled?: boolean;
  onChange: (seconds: number) => void;
}) {
  const minutes = Math.floor(Math.max(0, value) / 60);
  const seconds = Math.max(0, value) % 60;

  const update = (nextMinutes: number, nextSeconds: number) => {
    const normalizedMinutes = Number.isFinite(nextMinutes) ? Math.max(0, Math.floor(nextMinutes)) : 0;
    const normalizedSeconds = Number.isFinite(nextSeconds) ? Math.min(59, Math.max(0, Math.floor(nextSeconds))) : 0;
    onChange(Math.max(1, normalizedMinutes * 60 + normalizedSeconds));
  };

  return (
    <div className="duration-input">
      <input
        disabled={disabled}
        aria-label="分钟"
        type="number"
        min="0"
        value={minutes}
        onChange={(event) => update(Number(event.target.value), seconds)}
      />
      <span>分</span>
      <input
        disabled={disabled}
        aria-label="秒"
        type="number"
        min="0"
        max="59"
        value={seconds}
        onChange={(event) => update(minutes, Number(event.target.value))}
      />
      <span>秒</span>
    </div>
  );
}

export default App;
