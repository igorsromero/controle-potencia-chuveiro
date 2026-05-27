import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { HistoryData } from '../types/types';
import { dataApi, ConsumptionSummary, ShowerStats } from '../services/dataApi';
import { useAuth } from './AuthContext';

interface DataContextType {
  // Estado
  history: HistoryData[];
  consumption: ConsumptionSummary | null;
  stats: ShowerStats | null;
  isLoading: boolean;
  error: string | null;
  
  // Ações
  refreshHistory: () => Promise<void>;
  refreshConsumption: () => Promise<void>;
  refreshStats: () => Promise<void>;
  refreshAll: () => Promise<void>;
  addShower: (shower: Omit<HistoryData, 'id'>) => Promise<HistoryData | null>;
  deleteShower: (id: number) => Promise<boolean>;
  clearAllHistory: () => Promise<boolean>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

interface DataProviderProps {
  children: ReactNode;
}

export function DataProvider({ children }: DataProviderProps) {
  const { user } = useAuth();
  const [history, setHistory] = useState<HistoryData[]>([]);
  const [consumption, setConsumption] = useState<ConsumptionSummary | null>(null);
  const [stats, setStats] = useState<ShowerStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Carrega histórico
  const refreshHistory = useCallback(async () => {
    try {
      const response = await dataApi.getHistory(user?.id);
      if (response.success && response.data) {
        setHistory(response.data);
        setError(null);
      } else {
        setError(response.error || 'Erro ao carregar histórico');
      }
    } catch (err) {
      setError('Erro ao carregar histórico');
      console.error(err);
    }
  }, [user?.id]);

  // Carrega dados de consumo
  const refreshConsumption = useCallback(async () => {
    try {
      const response = await dataApi.getConsumptionData(user?.id);
      if (response.success && response.data) {
        setConsumption(response.data);
      }
    } catch (err) {
      console.error('Erro ao carregar consumo:', err);
    }
  }, [user?.id]);

  // Carrega estatísticas
  const refreshStats = useCallback(async () => {
    try {
      const response = await dataApi.getStats(user?.id);
      if (response.success && response.data) {
        setStats(response.data);
      }
    } catch (err) {
      console.error('Erro ao carregar estatísticas:', err);
    }
  }, [user?.id]);

  // Carrega tudo
  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    await Promise.all([
      refreshHistory(),
      refreshConsumption(),
      refreshStats(),
    ]);
    setIsLoading(false);
  }, [refreshHistory, refreshConsumption, refreshStats]);

  // Adiciona um novo banho
  const addShower = useCallback(async (shower: Omit<HistoryData, 'id'>): Promise<HistoryData | null> => {
    try {
      const response = await dataApi.addToHistory(shower as HistoryData, user?.id);
      if (response.success && response.data) {
        // Atualiza estado local
        setHistory(prev => [...prev, response.data!]);
        // Atualiza consumo e stats em background
        refreshConsumption();
        refreshStats();
        return response.data;
      }
      return null;
    } catch (err) {
      console.error('Erro ao adicionar banho:', err);
      return null;
    }
  }, [user?.id, refreshConsumption, refreshStats]);

  // Remove um banho
  const deleteShower = useCallback(async (id: number): Promise<boolean> => {
    try {
      const response = await dataApi.deleteFromHistory(id, user?.id);
      if (response.success) {
        setHistory(prev => prev.filter(h => h.id !== id));
        refreshConsumption();
        refreshStats();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Erro ao deletar banho:', err);
      return false;
    }
  }, [user?.id, refreshConsumption, refreshStats]);

  // Limpa todo o histórico
  const clearAllHistory = useCallback(async (): Promise<boolean> => {
    try {
      const response = await dataApi.clearHistory(user?.id);
      if (response.success) {
        setHistory([]);
        refreshConsumption();
        refreshStats();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Erro ao limpar histórico:', err);
      return false;
    }
  }, [user?.id, refreshConsumption, refreshStats]);

  // Carrega dados iniciais e quando o usuário mudar
  useEffect(() => {
    if (user) {
      refreshAll();
    } else {
      // Limpa dados quando deslogar
      setHistory([]);
      setConsumption(null);
      setStats(null);
      setIsLoading(false);
    }
  }, [user?.id]);

  const value: DataContextType = {
    history,
    consumption,
    stats,
    isLoading,
    error,
    refreshHistory,
    refreshConsumption,
    refreshStats,
    refreshAll,
    addShower,
    deleteShower,
    clearAllHistory,
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (context === undefined) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
}

// Hooks específicos para conveniência
export function useHistory() {
  const { history, isLoading, error, refreshHistory, addShower, deleteShower } = useData();
  return { history, isLoading, error, refresh: refreshHistory, addShower, deleteShower };
}

export function useConsumption() {
  const { consumption, isLoading, refreshConsumption } = useData();
  return { consumption, isLoading, refresh: refreshConsumption };
}

export function useStats() {
  const { stats, isLoading, refreshStats } = useData();
  return { stats, isLoading, refresh: refreshStats };
}
