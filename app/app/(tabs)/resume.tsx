import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { PageContainer } from '@/layouts/styles';
import { StyleSheet, useColorScheme, ScrollView, RefreshControl, View, ActivityIndicator } from 'react-native';
import { BarChartComponent } from '@/components/Charts/BarChart';
import { LineChartComponent } from '@/components/Charts/LineChart';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConsumption, useStats, useHistory } from '@/app/context/DataContext';
import { useTariffs } from '@/app/context/SettingsContext';
import { useState, useCallback, useMemo } from 'react';
import { Ionicons } from '@expo/vector-icons';

export default function ConsumptionScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { consumption, isLoading, refresh: refreshConsumption } = useConsumption();
  const { stats, refresh: refreshStats } = useStats();
  const { history, refresh: refreshHistory } = useHistory();
  const { tariffs, calculateWaterCost, calculateEnergyCost, calculateTotalCost } = useTariffs();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshConsumption(), refreshStats(), refreshHistory()]);
    setRefreshing(false);
  }, [refreshConsumption, refreshStats, refreshHistory]);

  // Cálculos de custo mensal
  const monthlyEstimate = useMemo(() => {
    if (!history || history.length === 0) {
      return { waterCost: 0, energyCost: 0, totalCost: 0 };
    }

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    // Filtra banhos do mês atual
    const thisMonthShowers = history.filter(shower => {
      const showerDate = new Date(shower.startDate);
      return showerDate.getMonth() === currentMonth && showerDate.getFullYear() === currentYear;
    });
    
    // Calcula totais do mês
    let totalLiters = 0;
    let totalDurationMinutes = 0;
    
    thisMonthShowers.forEach(shower => {
      totalLiters += shower.qtdLiters || 0;
      const start = new Date(shower.startDate);
      const end = new Date(shower.endDate);
      totalDurationMinutes += (end.getTime() - start.getTime()) / 60000;
    });
    
    const waterCost = calculateWaterCost(totalLiters);
    const energyCost = calculateEnergyCost(totalDurationMinutes);
    const totalCost = waterCost + energyCost;
    
    return { waterCost, energyCost, totalCost, totalLiters, showerCount: thisMonthShowers.length };
  }, [history, calculateWaterCost, calculateEnergyCost]);

  // Comparativo com mês anterior
  const monthComparison = useMemo(() => {
    if (!history || history.length === 0) {
      return null;
    }

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    
    // Filtra banhos do mês atual e anterior
    const thisMonthShowers = history.filter(shower => {
      const showerDate = new Date(shower.startDate);
      return showerDate.getMonth() === currentMonth && showerDate.getFullYear() === currentYear;
    });
    
    const lastMonthShowers = history.filter(shower => {
      const showerDate = new Date(shower.startDate);
      return showerDate.getMonth() === lastMonth && showerDate.getFullYear() === lastMonthYear;
    });
    
    if (lastMonthShowers.length === 0) {
      return null;
    }
    
    // Calcula consumo de litros
    const thisMonthLiters = thisMonthShowers.reduce((sum, s) => sum + (s.qtdLiters || 0), 0);
    const lastMonthLiters = lastMonthShowers.reduce((sum, s) => sum + (s.qtdLiters || 0), 0);
    
    // Calcula duração total
    const calcDuration = (showers: typeof history) => 
      showers.reduce((sum, s) => {
        const start = new Date(s.startDate);
        const end = new Date(s.endDate);
        return sum + (end.getTime() - start.getTime()) / 60000;
      }, 0);
    
    const thisMonthDuration = calcDuration(thisMonthShowers);
    const lastMonthDuration = calcDuration(lastMonthShowers);
    
    // Calcula custos
    const thisMonthCost = calculateTotalCost(thisMonthLiters, thisMonthDuration);
    const lastMonthCost = calculateTotalCost(lastMonthLiters, lastMonthDuration);
    
    // Calcula diferença percentual
    const litersDiff = lastMonthLiters > 0 
      ? ((thisMonthLiters - lastMonthLiters) / lastMonthLiters) * 100 
      : 0;
    const costDiff = lastMonthCost > 0 
      ? ((thisMonthCost - lastMonthCost) / lastMonthCost) * 100 
      : 0;
    
    return {
      litersDiff: Math.round(litersDiff),
      costDiff: Math.round(costDiff),
      isEconomy: litersDiff < 0,
      thisMonthLiters,
      lastMonthLiters,
    };
  }, [history, calculateTotalCost]);

  if (isLoading && !consumption) {
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.tint} />
          <ThemedText color={colors.text} style={styles.loadingText}>
            Carregando dados...
          </ThemedText>
        </View>
      </SafeAreaView>
    );
  }

  // Dados padrão caso não tenha consumo carregado
  const defaultLabels = {
    daily: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    weekly: ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4'],
    monthly: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
    yearly: ['2022', '2023', '2024', '2025', '2026'],
  };

  const dailyData = consumption?.daily || [0, 0, 0, 0, 0, 0, 0];
  const dailyLabels = consumption?.labels.daily || defaultLabels.daily;
  
  const weeklyData = consumption?.weekly || [0, 0, 0, 0];
  const weeklyLabels = consumption?.labels.weekly || defaultLabels.weekly;
  
  const monthlyData = consumption?.monthly || Array(12).fill(0);
  const monthlyLabels = consumption?.labels.monthly || defaultLabels.monthly;
  
  const yearlyData = consumption?.yearly || Array(5).fill(0);
  const yearlyLabels = consumption?.labels.yearly || defaultLabels.yearly;

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView 
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tint}
          />
        }
      >
        <PageContainer>
          <ThemedText type='title' color={colors.text}>Consumo</ThemedText>
          
          {/* Cards de estatísticas */}
          {stats && (
            <View style={styles.statsContainer}>
              <View style={[styles.statCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
                <Ionicons name="water" size={24} color="#3B82F6" />
                <ThemedText color={colors.icon} style={styles.statLabel}>Total</ThemedText>
                <ThemedText type="subtitle" color={colors.text}>{stats.totalLiters}L</ThemedText>
              </View>
              
              <View style={[styles.statCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
                <Ionicons name="calculator" size={24} color="#10B981" />
                <ThemedText color={colors.icon} style={styles.statLabel}>Média</ThemedText>
                <ThemedText type="subtitle" color={colors.text}>{stats.avgLitersPerShower}L/banho</ThemedText>
              </View>
              
              <View style={[styles.statCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
                <Ionicons name="time" size={24} color="#F59E0B" />
                <ThemedText color={colors.icon} style={styles.statLabel}>Duração</ThemedText>
                <ThemedText type="subtitle" color={colors.text}>{stats.avgDuration}min</ThemedText>
              </View>
              
              <View style={[styles.statCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
                <Ionicons name="thermometer" size={24} color="#EF4444" />
                <ThemedText color={colors.icon} style={styles.statLabel}>Temp.</ThemedText>
                <ThemedText type="subtitle" color={colors.text}>{stats.avgTemperature}°C</ThemedText>
              </View>
            </View>
          )}

          {/* Card de Estimativa Mensal */}
          <View style={[styles.estimateCard, { backgroundColor: colorScheme === 'dark' ? '#1a3a1a' : '#e8f5e9' }]}>
            <View style={styles.estimateHeader}>
              <Ionicons name="cash-outline" size={28} color="#27ae60" />
              <ThemedText type="subtitle" color={colors.text} style={styles.estimateTitle}>
                Estimativa do Mês
              </ThemedText>
            </View>
            
            <View style={styles.estimateContent}>
              <View style={styles.estimateRow}>
                <ThemedText color={colors.icon}>Água ({monthlyEstimate.totalLiters || 0}L)</ThemedText>
                <ThemedText color={colors.text} style={styles.estimateValue}>
                  R$ {monthlyEstimate.waterCost.toFixed(2)}
                </ThemedText>
              </View>
              
              <View style={styles.estimateRow}>
                <ThemedText color={colors.icon}>Energia</ThemedText>
                <ThemedText color={colors.text} style={styles.estimateValue}>
                  R$ {monthlyEstimate.energyCost.toFixed(2)}
                </ThemedText>
              </View>
              
              <View style={[styles.estimateRow, styles.totalRow]}>
                <ThemedText type="subtitle" color={colors.text}>Total Estimado</ThemedText>
                <ThemedText type="subtitle" color="#27ae60" style={styles.totalValue}>
                  R$ {monthlyEstimate.totalCost.toFixed(2)}
                </ThemedText>
              </View>
              
              <ThemedText color={colors.icon} style={styles.estimateHint}>
                {monthlyEstimate.showerCount || 0} banhos este mês
              </ThemedText>
            </View>
          </View>

          {/* Card de Comparativo Mensal */}
          {monthComparison && (
            <View style={[
              styles.comparisonCard, 
              { backgroundColor: monthComparison.isEconomy 
                ? (colorScheme === 'dark' ? '#1a3a1a' : '#e8f5e9')
                : (colorScheme === 'dark' ? '#3a1a1a' : '#ffebee')
              }
            ]}>
              <View style={styles.comparisonHeader}>
                <Ionicons 
                  name={monthComparison.isEconomy ? "trending-down" : "trending-up"} 
                  size={28} 
                  color={monthComparison.isEconomy ? "#27ae60" : "#e74c3c"} 
                />
                <ThemedText type="subtitle" color={colors.text} style={styles.comparisonTitle}>
                  Comparativo com Mês Anterior
                </ThemedText>
              </View>
              
              <View style={styles.comparisonContent}>
                <View style={styles.comparisonItem}>
                  <ThemedText color={colors.icon}>Consumo de Água</ThemedText>
                  <View style={styles.comparisonValue}>
                    <ThemedText 
                      type="subtitle" 
                      color={monthComparison.isEconomy ? "#27ae60" : "#e74c3c"}
                    >
                      {monthComparison.isEconomy ? "" : "+"}{monthComparison.litersDiff}%
                    </ThemedText>
                    <ThemedText color={colors.icon} style={styles.comparisonDetail}>
                      {monthComparison.thisMonthLiters}L vs {monthComparison.lastMonthLiters}L
                    </ThemedText>
                  </View>
                </View>
                
                <View style={styles.comparisonItem}>
                  <ThemedText color={colors.icon}>Custo Estimado</ThemedText>
                  <ThemedText 
                    type="subtitle" 
                    color={monthComparison.costDiff <= 0 ? "#27ae60" : "#e74c3c"}
                  >
                    {monthComparison.costDiff <= 0 ? "" : "+"}{monthComparison.costDiff}%
                  </ThemedText>
                </View>
                
                <ThemedText 
                  color={monthComparison.isEconomy ? "#27ae60" : "#e74c3c"} 
                  style={styles.comparisonMessage}
                >
                  {monthComparison.isEconomy 
                    ? "🎉 Parabéns! Você está economizando!"
                    : "📈 Seu consumo aumentou. Tente banhos mais curtos!"
                  }
                </ThemedText>
              </View>
            </View>
          )}

          <BarChartComponent
            title='Consumo diário (últimos 7 dias)'
            data={dailyData}
            fill="#3B82F6"
            labels={dailyLabels}
            suffix="L"
          />
          
          <LineChartComponent
            title='Consumo semanal (últimas 4 semanas)'
            data={weeklyData}
            fill="#10B981"
            labels={weeklyLabels}
            suffix="L"
          />
          
          <BarChartComponent
            title='Consumo mensal (últimos 12 meses)'
            data={monthlyData}
            fill="#F59E0B"
            labels={monthlyLabels}
            suffix="L"
          />
          
          <BarChartComponent
            title='Consumo anual (últimos 5 anos)'
            data={yearlyData}
            fill="#8B5CF6"
            labels={yearlyLabels}
            suffix="L"
          />
        </PageContainer>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 8,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
  },
  statLabel: {
    fontSize: 12,
    marginTop: 4,
    marginBottom: 2,
  },
  // Estilos do card de estimativa
  estimateCard: {
    borderRadius: 16,
    padding: 20,
    marginVertical: 16,
  },
  estimateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  estimateTitle: {
    marginLeft: 12,
  },
  estimateContent: {
    gap: 8,
  },
  estimateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  estimateValue: {
    fontWeight: '500',
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(128, 128, 128, 0.3)',
    paddingTop: 12,
    marginTop: 8,
  },
  totalValue: {
    fontSize: 20,
  },
  estimateHint: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
  // Estilos do card de comparativo
  comparisonCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  comparisonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  comparisonTitle: {
    marginLeft: 12,
  },
  comparisonContent: {
    gap: 12,
  },
  comparisonItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  comparisonValue: {
    alignItems: 'flex-end',
  },
  comparisonDetail: {
    fontSize: 12,
  },
  comparisonMessage: {
    textAlign: 'center',
    marginTop: 8,
    fontSize: 14,
    fontWeight: '500',
  },
});
