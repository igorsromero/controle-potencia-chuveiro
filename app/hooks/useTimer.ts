import { useState, useEffect, useCallback, useRef } from 'react';

interface UseTimerReturn {
  /** Tempo decorrido em segundos */
  seconds: number;
  /** Tempo formatado como "MM:SS" ou "HH:MM:SS" */
  formatted: string;
  /** Se o timer está rodando */
  isRunning: boolean;
  /** Inicia o timer */
  start: () => void;
  /** Para o timer */
  stop: () => void;
  /** Reseta o timer para zero */
  reset: () => void;
  /** Pausa/resume o timer */
  toggle: () => void;
  /** Define um valor específico para os segundos */
  setSeconds: (value: number) => void;
}

/**
 * Hook personalizado para gerenciar um cronômetro
 * @param initialSeconds - Valor inicial em segundos (padrão: 0)
 * @param autoStart - Se deve iniciar automaticamente (padrão: false)
 */
export function useTimer(initialSeconds: number = 0, autoStart: boolean = false): UseTimerReturn {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(autoStart);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Limpa o intervalo ao desmontar
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  // Gerencia o intervalo do timer
  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        setSeconds(prev => prev + 1);
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning]);

  const start = useCallback(() => {
    setIsRunning(true);
  }, []);

  const stop = useCallback(() => {
    setIsRunning(false);
  }, []);

  const reset = useCallback(() => {
    setSeconds(initialSeconds);
    setIsRunning(false);
  }, [initialSeconds]);

  const toggle = useCallback(() => {
    setIsRunning(prev => !prev);
  }, []);

  // Define um valor específico para os segundos
  const setSecondsValue = useCallback((value: number) => {
    setSeconds(value);
  }, []);

  // Formata o tempo como MM:SS ou HH:MM:SS
  const formatted = formatTime(seconds);

  return {
    seconds,
    formatted,
    isRunning,
    start,
    stop,
    reset,
    toggle,
    setSeconds: setSecondsValue,
  };
}

/**
 * Formata segundos para string legível
 * @param totalSeconds - Total de segundos
 * @returns String formatada "MM:SS" ou "HH:MM:SS"
 */
export function formatTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
  }
  return `${pad(minutes)}:${pad(secs)}`;
}
