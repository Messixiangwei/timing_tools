import { useEffect, useMemo, useRef } from "react";
import type { AppSettings } from "../core/timerSettings";

export function useAlertEffects(settings: AppSettings) {
  const audioContextRef = useRef<AudioContext | null>(null);

  const api = useMemo(() => {
    const getAudioContext = () => {
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext();
      }
      return audioContextRef.current;
    };

    const playTone = (frequency: number, durationMs: number) => {
      if (!settings.alerts.soundEnabled) {
        return;
      }

      const context = getAudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = "sine";
      gain.gain.setValueAtTime(0.001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + durationMs / 1000);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + durationMs / 1000);
    };

    return {
      playWarning() {
        playTone(880, 160);
      },
      playEnded() {
        playTone(440, 220);
        window.setTimeout(() => playTone(660, 260), 260);
      },
      vibrate(pattern: number | number[]) {
        if (settings.alerts.vibrationEnabled && "vibrate" in navigator) {
          navigator.vibrate(pattern);
        }
      }
    };
  }, [settings.alerts.soundEnabled, settings.alerts.vibrationEnabled]);

  useEffect(() => {
    return () => {
      void audioContextRef.current?.close();
    };
  }, []);

  return api;
}
