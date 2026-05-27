import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SETTINGS_STORAGE_KEY = '@shower_app:settings';

export interface ShowerGoals {
  timeLimit: number; // em segundos (0 = sem limite)
  litersLimit: number; // em litros (0 = sem limite)
  alertEnabled: boolean;
  vibrationEnabled: boolean;
}

export interface Tariffs {
  waterPricePerM3: number; // R$ por m³ de água
  energyPricePerKwh: number; // R$ por kWh
  showerPowerKw: number; // Potência do chuveiro em kW
}

export interface AppSettings {
  goals: ShowerGoals;
  tariffs: Tariffs;
}

interface SettingsContextType {
  settings: AppSettings;
  isLoading: boolean;
  updateGoals: (goals: Partial<ShowerGoals>) => Promise<void>;
  updateTariffs: (tariffs: Partial<Tariffs>) => Promise<void>;
  resetSettings: () => Promise<void>;
  // Funções de cálculo
  calculateWaterCost: (liters: number) => number;
  calculateEnergyCost: (durationMinutes: number) => number;
  calculateTotalCost: (liters: number, durationMinutes: number) => number;
}

const defaultSettings: AppSettings = {
  goals: {
    timeLimit: 300, // 5 minutos padrão
    litersLimit: 50, // 50 litros padrão
    alertEnabled: true,
    vibrationEnabled: true,
  },
  tariffs: {
    waterPricePerM3: 12.50, // R$ médio por m³ no Brasil
    energyPricePerKwh: 0.75, // R$ médio por kWh
    showerPowerKw: 5.5, // Potência média de chuveiro elétrico
  },
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

interface SettingsProviderProps {
  children: ReactNode;
}

export function SettingsProvider({ children }: SettingsProviderProps) {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [isLoading, setIsLoading] = useState(true);

  // Carrega configurações do AsyncStorage
  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const stored = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setSettings({ ...defaultSettings, ...parsed });
      }
    } catch (error) {
      console.error('Erro ao carregar configurações:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveSettings = async (newSettings: AppSettings) => {
    try {
      await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(newSettings));
      setSettings(newSettings);
    } catch (error) {
      console.error('Erro ao salvar configurações:', error);
    }
  };

  const updateGoals = useCallback(async (goals: Partial<ShowerGoals>) => {
    const newSettings = {
      ...settings,
      goals: { ...settings.goals, ...goals },
    };
    await saveSettings(newSettings);
  }, [settings]);

  const updateTariffs = useCallback(async (tariffs: Partial<Tariffs>) => {
    const newSettings = {
      ...settings,
      tariffs: { ...settings.tariffs, ...tariffs },
    };
    await saveSettings(newSettings);
  }, [settings]);

  const resetSettings = useCallback(async () => {
    await saveSettings(defaultSettings);
  }, []);

  // Calcula custo de água
  const calculateWaterCost = useCallback((liters: number): number => {
    const m3 = liters / 1000;
    return m3 * settings.tariffs.waterPricePerM3;
  }, [settings.tariffs.waterPricePerM3]);

  // Calcula custo de energia (chuveiro elétrico)
  const calculateEnergyCost = useCallback((durationMinutes: number): number => {
    const hours = durationMinutes / 60;
    const kwhUsed = settings.tariffs.showerPowerKw * hours;
    return kwhUsed * settings.tariffs.energyPricePerKwh;
  }, [settings.tariffs.showerPowerKw, settings.tariffs.energyPricePerKwh]);

  // Calcula custo total
  const calculateTotalCost = useCallback((liters: number, durationMinutes: number): number => {
    return calculateWaterCost(liters) + calculateEnergyCost(durationMinutes);
  }, [calculateWaterCost, calculateEnergyCost]);

  const value: SettingsContextType = {
    settings,
    isLoading,
    updateGoals,
    updateTariffs,
    resetSettings,
    calculateWaterCost,
    calculateEnergyCost,
    calculateTotalCost,
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}

// Hook para usar apenas metas
export function useGoals() {
  const { settings, updateGoals } = useSettings();
  return { goals: settings.goals, updateGoals };
}

// Hook para usar apenas tarifas
export function useTariffs() {
  const { settings, updateTariffs, calculateWaterCost, calculateEnergyCost, calculateTotalCost } = useSettings();
  return { 
    tariffs: settings.tariffs, 
    updateTariffs, 
    calculateWaterCost, 
    calculateEnergyCost, 
    calculateTotalCost 
  };
}
