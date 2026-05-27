import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { HistoryData, TemperatureData } from '../types/types';

export type ShowerPhase = 
  | 'idle'           // Aguardando usuário configurar
  | 'ready'          // Temperatura definida, aguardando fluxo de água
  | 'showering'      // Banho em andamento
  | 'finished';      // Banho finalizado, mostrando resumo

export interface ShowerSession {
  targetTemperature: number;
  startTime: Date | null;
  endTime: Date | null;
  temperatureReadings: TemperatureData[];
  currentTemperature: number;
  totalLiters: number;
}

interface ShowerContextType {
  // Estado atual
  phase: ShowerPhase;
  session: ShowerSession;
  history: HistoryData[];
  
  // Ações
  setTargetTemperature: (temp: number) => void;
  startShower: () => void;
  recordTemperature: (temp: number) => void;
  finishShower: (totalLiters: number) => void;
  resetSession: () => void;
  addToHistory: (data: HistoryData) => void;
  
  // Computed
  getAverageTemperature: () => number;
  getDurationInSeconds: () => number;
}

const defaultSession: ShowerSession = {
  targetTemperature: 38,
  startTime: null,
  endTime: null,
  temperatureReadings: [],
  currentTemperature: 0,
  totalLiters: 0,
};

const ShowerContext = createContext<ShowerContextType | undefined>(undefined);

interface ShowerProviderProps {
  children: ReactNode;
  initialHistory?: HistoryData[];
}

export function ShowerProvider({ children, initialHistory = [] }: ShowerProviderProps) {
  const [phase, setPhase] = useState<ShowerPhase>('idle');
  const [session, setSession] = useState<ShowerSession>(defaultSession);
  const [history, setHistory] = useState<HistoryData[]>(initialHistory);

  const setTargetTemperature = useCallback((temp: number) => {
    setSession(prev => ({ ...prev, targetTemperature: temp }));
  }, []);

  const startShower = useCallback(() => {
    const now = new Date();
    setSession(prev => ({
      ...prev,
      startTime: now,
      endTime: null,
      temperatureReadings: [],
      totalLiters: 0,
    }));
    setPhase('showering');
  }, []);

  const recordTemperature = useCallback((temp: number) => {
    const now = new Date();
    const dateStr = now.toISOString().replace('T', ' ').substring(0, 19);
    
    setSession(prev => ({
      ...prev,
      currentTemperature: temp,
      temperatureReadings: [
        ...prev.temperatureReadings,
        { date: dateStr, temperature: Math.round(temp) }
      ],
    }));
  }, []);

  const finishShower = useCallback((totalLiters: number) => {
    const now = new Date();
    setSession(prev => ({
      ...prev,
      endTime: now,
      totalLiters,
    }));
    setPhase('finished');
  }, []);

  const resetSession = useCallback(() => {
    setSession(defaultSession);
    setPhase('idle');
  }, []);

  const addToHistory = useCallback((data: HistoryData) => {
    setHistory(prev => [...prev, data]);
  }, []);

  const getAverageTemperature = useCallback(() => {
    const readings = session.temperatureReadings;
    if (readings.length === 0) return 0;
    
    const sum = readings.reduce((acc, r) => acc + r.temperature, 0);
    return Math.round((sum / readings.length) * 10) / 10;
  }, [session.temperatureReadings]);

  const getDurationInSeconds = useCallback(() => {
    if (!session.startTime) return 0;
    
    const endTime = session.endTime || new Date();
    return Math.floor((endTime.getTime() - session.startTime.getTime()) / 1000);
  }, [session.startTime, session.endTime]);

  const value: ShowerContextType = {
    phase,
    session,
    history,
    setTargetTemperature,
    startShower,
    recordTemperature,
    finishShower,
    resetSession,
    addToHistory,
    getAverageTemperature,
    getDurationInSeconds,
  };

  return (
    <ShowerContext.Provider value={value}>
      {children}
    </ShowerContext.Provider>
  );
}

export function useShower() {
  const context = useContext(ShowerContext);
  if (context === undefined) {
    throw new Error('useShower must be used within a ShowerProvider');
  }
  return context;
}
