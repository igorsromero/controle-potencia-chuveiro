/**
 * Serviço de API para buscar e gerenciar dados de histórico e consumo
 * 
 * Este serviço pode ser configurado para:
 * 1. Usar dados locais (AsyncStorage) - para funcionar offline
 * 2. Usar uma API backend - para sincronizar entre dispositivos
 * 3. Usar o hardware (ESP32) - para dados em tempo real
 * 
 * Configure a URL do seu backend abaixo ou use o modo local.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { HistoryData } from '../types/types';
import { historyData as mockData } from '../utils/mock-data';

// Configuração do backend (se houver)
const BACKEND_URL = 'http://seu-backend.com/api'; // Altere para sua API
const USE_BACKEND = false; // Mude para true quando tiver um backend

// Chaves do AsyncStorage (base - será concatenado com userId)
const STORAGE_KEYS = {
  HISTORY: '@shower_history',
  SETTINGS: '@shower_settings',
};

// Obtém a chave de storage para um usuário específico
const getStorageKey = (baseKey: string, userId?: number) => {
  if (userId) {
    return `${baseKey}_user_${userId}`;
  }
  return baseKey;
};

export interface ConsumptionSummary {
  daily: number[];
  weekly: number[];
  monthly: number[];
  yearly: number[];
  labels: {
    daily: string[];
    weekly: string[];
    monthly: string[];
    yearly: string[];
  };
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// ============================================================================
// HISTÓRICO
// ============================================================================

/**
 * Busca todo o histórico de banhos do usuário
 */
export async function getHistory(userId?: number): Promise<ApiResponse<HistoryData[]>> {
  try {
    if (USE_BACKEND) {
      const response = await fetch(`${BACKEND_URL}/history`);
      if (!response.ok) throw new Error('Erro ao buscar histórico');
      const data = await response.json();
      return { success: true, data };
    }

    // Modo local - AsyncStorage com chave por usuário
    const storageKey = getStorageKey(STORAGE_KEYS.HISTORY, userId);
    const stored = await AsyncStorage.getItem(storageKey);
    if (stored) {
      return { success: true, data: JSON.parse(stored) };
    }
    
    // Se não há dados salvos, retorna array vazio (sem mock para novos usuários)
    return { success: true, data: [] };
  } catch (error) {
    console.error('Erro ao buscar histórico:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
      data: [], // Array vazio em caso de erro
    };
  }
}

/**
 * Adiciona um novo banho ao histórico
 */
export async function addToHistory(shower: HistoryData, userId?: number): Promise<ApiResponse<HistoryData>> {
  try {
    if (USE_BACKEND) {
      const response = await fetch(`${BACKEND_URL}/history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shower),
      });
      if (!response.ok) throw new Error('Erro ao salvar banho');
      const data = await response.json();
      return { success: true, data };
    }

    // Modo local - AsyncStorage com chave por usuário
    const storageKey = getStorageKey(STORAGE_KEYS.HISTORY, userId);
    const historyResponse = await getHistory(userId);
    const history = historyResponse.data || [];
    
    // Gera ID único
    const newShower = {
      ...shower,
      id: history.length > 0 ? Math.max(...history.map(h => h.id)) + 1 : 1,
    };
    
    history.push(newShower);
    await AsyncStorage.setItem(storageKey, JSON.stringify(history));
    
    return { success: true, data: newShower };
  } catch (error) {
    console.error('Erro ao salvar banho:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

/**
 * Remove um banho do histórico
 */
export async function deleteFromHistory(id: number, userId?: number): Promise<ApiResponse<void>> {
  try {
    if (USE_BACKEND) {
      const response = await fetch(`${BACKEND_URL}/history/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Erro ao deletar banho');
      return { success: true };
    }

    // Modo local
    const storageKey = getStorageKey(STORAGE_KEYS.HISTORY, userId);
    const historyResponse = await getHistory(userId);
    const history = historyResponse.data || [];
    const filtered = history.filter(h => h.id !== id);
    await AsyncStorage.setItem(storageKey, JSON.stringify(filtered));
    
    return { success: true };
  } catch (error) {
    console.error('Erro ao deletar banho:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

/**
 * Limpa todo o histórico
 */
export async function clearHistory(userId?: number): Promise<ApiResponse<void>> {
  try {
    if (USE_BACKEND) {
      const response = await fetch(`${BACKEND_URL}/history`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Erro ao limpar histórico');
      return { success: true };
    }

    const storageKey = getStorageKey(STORAGE_KEYS.HISTORY, userId);
    await AsyncStorage.setItem(storageKey, JSON.stringify([]));
    return { success: true };
  } catch (error) {
    console.error('Erro ao limpar histórico:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

// ============================================================================
// CONSUMO
// ============================================================================

/**
 * Calcula dados de consumo a partir do histórico
 */
export async function getConsumptionData(userId?: number): Promise<ApiResponse<ConsumptionSummary>> {
  try {
    const historyResponse = await getHistory(userId);
    const history = historyResponse.data || [];
    
    const now = new Date();
    
    // Dados diários (últimos 7 dias)
    const dailyData = calculateDailyConsumption(history, now, 7);
    
    // Dados semanais (últimas 4 semanas)
    const weeklyData = calculateWeeklyConsumption(history, now, 4);
    
    // Dados mensais (últimos 12 meses)
    const monthlyData = calculateMonthlyConsumption(history, now, 12);
    
    // Dados anuais (últimos 5 anos)
    const yearlyData = calculateYearlyConsumption(history, now, 5);
    
    return {
      success: true,
      data: {
        daily: dailyData.values,
        weekly: weeklyData.values,
        monthly: monthlyData.values,
        yearly: yearlyData.values,
        labels: {
          daily: dailyData.labels,
          weekly: weeklyData.labels,
          monthly: monthlyData.labels,
          yearly: yearlyData.labels,
        },
      },
    };
  } catch (error) {
    console.error('Erro ao calcular consumo:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

// ============================================================================
// FUNÇÕES AUXILIARES DE CÁLCULO
// ============================================================================

function parseDate(dateStr: string): Date {
  // Formato esperado: "2024-10-01 08:00:00"
  return new Date(dateStr.replace(' ', 'T'));
}

function calculateDailyConsumption(
  history: HistoryData[],
  now: Date,
  days: number
): { values: number[]; labels: string[] } {
  const values: number[] = [];
  const labels: string[] = [];
  const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    date.setHours(0, 0, 0, 0);
    
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);
    
    const dailyTotal = history
      .filter(h => {
        const showerDate = parseDate(h.startDate);
        return showerDate >= date && showerDate < nextDate;
      })
      .reduce((sum, h) => sum + h.qtdLiters, 0);
    
    values.push(Math.round(dailyTotal));
    labels.push(dayNames[date.getDay()]);
  }
  
  return { values, labels };
}

function calculateWeeklyConsumption(
  history: HistoryData[],
  now: Date,
  weeks: number
): { values: number[]; labels: string[] } {
  const values: number[] = [];
  const labels: string[] = [];
  
  for (let i = weeks - 1; i >= 0; i--) {
    const weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() - (i * 7));
    weekEnd.setHours(23, 59, 59, 999);
    
    const weekStart = new Date(weekEnd);
    weekStart.setDate(weekStart.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);
    
    const weeklyTotal = history
      .filter(h => {
        const showerDate = parseDate(h.startDate);
        return showerDate >= weekStart && showerDate <= weekEnd;
      })
      .reduce((sum, h) => sum + h.qtdLiters, 0);
    
    values.push(Math.round(weeklyTotal));
    labels.push(`Sem ${weeks - i}`);
  }
  
  return { values, labels };
}

function calculateMonthlyConsumption(
  history: HistoryData[],
  now: Date,
  months: number
): { values: number[]; labels: string[] } {
  const values: number[] = [];
  const labels: string[] = [];
  const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  
  for (let i = months - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);
    
    const monthlyTotal = history
      .filter(h => {
        const showerDate = parseDate(h.startDate);
        return showerDate >= date && showerDate < nextMonth;
      })
      .reduce((sum, h) => sum + h.qtdLiters, 0);
    
    values.push(Math.round(monthlyTotal));
    labels.push(monthNames[date.getMonth()]);
  }
  
  return { values, labels };
}

function calculateYearlyConsumption(
  history: HistoryData[],
  now: Date,
  years: number
): { values: number[]; labels: string[] } {
  const values: number[] = [];
  const labels: string[] = [];
  
  for (let i = years - 1; i >= 0; i--) {
    const year = now.getFullYear() - i;
    const yearStart = new Date(year, 0, 1);
    const yearEnd = new Date(year + 1, 0, 1);
    
    const yearlyTotal = history
      .filter(h => {
        const showerDate = parseDate(h.startDate);
        return showerDate >= yearStart && showerDate < yearEnd;
      })
      .reduce((sum, h) => sum + h.qtdLiters, 0);
    
    values.push(Math.round(yearlyTotal));
    labels.push(year.toString());
  }
  
  return { values, labels };
}

// ============================================================================
// ESTATÍSTICAS
// ============================================================================

export interface ShowerStats {
  totalShowers: number;
  totalLiters: number;
  avgLitersPerShower: number;
  avgDuration: number; // em minutos
  avgTemperature: number;
  lastShowerDate: string | null;
}

/**
 * Calcula estatísticas gerais do histórico
 */
export async function getStats(userId?: number): Promise<ApiResponse<ShowerStats>> {
  try {
    const historyResponse = await getHistory(userId);
    const history = historyResponse.data || [];
    
    if (history.length === 0) {
      return {
        success: true,
        data: {
          totalShowers: 0,
          totalLiters: 0,
          avgLitersPerShower: 0,
          avgDuration: 0,
          avgTemperature: 0,
          lastShowerDate: null,
        },
      };
    }
    
    const totalLiters = history.reduce((sum, h) => sum + h.qtdLiters, 0);
    
    const durations = history.map(h => {
      const start = parseDate(h.startDate);
      const end = parseDate(h.endDate);
      return (end.getTime() - start.getTime()) / 60000; // minutos
    });
    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
    
    const allTemps = history.flatMap(h => h.temperatures.map(t => t.temperature));
    const avgTemperature = allTemps.length > 0
      ? allTemps.reduce((a, b) => a + b, 0) / allTemps.length
      : 0;
    
    const sortedHistory = [...history].sort((a, b) => 
      parseDate(b.startDate).getTime() - parseDate(a.startDate).getTime()
    );
    
    return {
      success: true,
      data: {
        totalShowers: history.length,
        totalLiters: Math.round(totalLiters),
        avgLitersPerShower: Math.round(totalLiters / history.length),
        avgDuration: Math.round(avgDuration * 10) / 10,
        avgTemperature: Math.round(avgTemperature * 10) / 10,
        lastShowerDate: sortedHistory[0]?.startDate || null,
      },
    };
  } catch (error) {
    console.error('Erro ao calcular estatísticas:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

// ============================================================================
// EXPORTA API UNIFICADA
// ============================================================================

export const dataApi = {
  // Histórico
  getHistory,
  addToHistory,
  deleteFromHistory,
  clearHistory,
  
  // Consumo
  getConsumptionData,
  
  // Estatísticas
  getStats,
};
