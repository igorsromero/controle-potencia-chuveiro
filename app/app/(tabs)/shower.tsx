import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useColorScheme,
  ActivityIndicator,
  Alert,
  ScrollView,
  Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { useTimer, formatTime } from '@/hooks/useTimer';
import { showerApi, ShowerSessionStatus } from '@/app/services/showerApi';
import { HistoryData, TemperatureData } from '@/app/types/types';
import { useData } from '@/app/context/DataContext';
import { useGoals } from '@/app/context/SettingsContext';
import { Ionicons } from '@expo/vector-icons';

type ShowerPhase = 'idle' | 'waiting' | 'showering' | 'finished';

interface ShowerSummary {
  duration: number; // em segundos
  averageTemperature: number;
  totalLiters: number;
  temperatureReadings: TemperatureData[];
  startTime: Date;
  endTime: Date;
}

// Intervalo de polling em ms
const POLLING_INTERVAL = 5000; // 5 segundos para temperatura e detecção de fim
const STATUS_CHECK_INTERVAL = 2000; // 2 segundos para verificar início/fim
const SESSION_POLL_INTERVAL = 5000; // 5 segundos para verificar banho externo

export default function ShowerScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  
  // Hook do Context para salvar no histórico
  const { addShower } = useData();
  
  // Hook para metas
  const { goals } = useGoals();

  // Estado da fase atual
  const [phase, setPhase] = useState<ShowerPhase>('idle');
  
  // Configurações
  const [targetTemperature, setTargetTemperature] = useState(38);
  
  // Dados do banho em andamento
  const [currentTemperature, setCurrentTemperature] = useState(0);
  const [temperatureReadings, setTemperatureReadings] = useState<TemperatureData[]>([]);
  const [startTime, setStartTime] = useState<Date | null>(null);
  
  // Resumo do banho finalizado
  const [summary, setSummary] = useState<ShowerSummary | null>(null);
  
  // Estados de loading
  const [isSettingTemp, setIsSettingTemp] = useState(false);
  const [temperatureSet, setTemperatureSet] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  
  // Estados de alerta (10s antes do fim)
  const [approachingEndAlertTriggered, setApproachingEndAlertTriggered] = useState(false);
  const [isApproachingEnd, setIsApproachingEnd] = useState(false);
  
  // Ref para evitar dupla chamada de auto-stop
  const autoStopTriggeredRef = useRef(false);
  
  // Estados de sincronização com servidor
  const [serverTime, setServerTime] = useState(0); // Tempo do servidor em segundos
  const [lastServerSync, setLastServerSync] = useState(0); // Timestamp último sync
  
  // Estado para banho pendente no servidor (aguardando sync)
  const [hasPendingShower, setHasPendingShower] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  
  // Timer/cronômetro
  const timer = useTimer(0, false);
  
  // Refs para intervalos
  const statusIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const temperatureIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  
  // Ref para phase atual (para usar em callbacks)
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  
  // Flag para indicar que estamos ativamente monitorando um banho
  const isMonitoringShower = useRef(false);
  
  // Ref para a função fetchTemperature (para o interval sempre usar a versão mais recente)
  const fetchTemperatureRef = useRef<(() => Promise<void>) | null>(null);

  // Função para disparar alerta 10 segundos antes do fim
  const triggerApproachingEndAlert = useCallback(() => {
    if (approachingEndAlertTriggered) return;
    
    setApproachingEndAlertTriggered(true);
    setIsApproachingEnd(true);
    
    // Vibração em padrão de alerta
    if (goals.vibrationEnabled) {
      Vibration.vibrate([0, 500, 200, 500, 200, 500]);
    }
    
    // Mostra alerta visual
    if (goals.alertEnabled) {
      Alert.alert(
        '⏱️ Banho finalizando!',
        'Faltam 10 segundos para o banho ser finalizado automaticamente.',
        [{ text: 'OK', style: 'default' }]
      );
    }
  }, [approachingEndAlertTriggered, goals.vibrationEnabled, goals.alertEnabled]);

  // Dispara alerta 10 segundos antes do fim
  useEffect(() => {
    if (phase === 'showering' && goals.timeLimit > 0 && !approachingEndAlertTriggered) {
      if (timer.seconds >= goals.timeLimit - 10) {
        triggerApproachingEndAlert();
      }
    }
  }, [timer.seconds, phase, goals.timeLimit, approachingEndAlertTriggered, triggerApproachingEndAlert]);

  // Limpa intervalos ao desmontar
  useEffect(() => {
    return () => {
      if (statusIntervalRef.current) clearInterval(statusIntervalRef.current);
      if (temperatureIntervalRef.current) clearInterval(temperatureIntervalRef.current);
      if (sessionPollRef.current) clearInterval(sessionPollRef.current);
    };
  }, []);

  // ============================================
  // SINCRONIZAÇÃO COM BANHO EXTERNO
  // ============================================

  // Verifica periodicamente se há banho em andamento no servidor (sensor de fluxo)
  const checkForActiveShower = useCallback(async () => {
    if (phaseRef.current !== 'idle' && phaseRef.current !== 'waiting') return;
    
    try {
      const response = await showerApi.getSessionStatus();
      
      if (response.success && response.data) {
        const { banhoAtivo, tempoDecorrido, temperaturaAlvo, temperaturaAtual, temBanhoPendente } = response.data;
        
        // Atualiza flag de banho pendente para sincronização
        setHasPendingShower(temBanhoPendente ?? false);
        
        if (banhoAtivo) {
          // Sensor de fluxo detectou água — iniciar banho automaticamente
          console.log('[APP] Sensor de fluxo detectou banho ativo, iniciando...');
          
          const startDate = new Date();
          startDate.setSeconds(startDate.getSeconds() - tempoDecorrido);
          
          setStartTime(startDate);
          setTargetTemperature(temperaturaAlvo);
          setCurrentTemperature(temperaturaAtual);
          setTemperatureReadings([]);
          
          timer.reset();
          timer.setSeconds(tempoDecorrido);
          timer.start();
          
          setPhase('showering');
          startTemperaturePolling();
        }
      }
    } catch (error) {
      console.log('Erro ao verificar banho:', error);
    }
  }, [timer]);

  // Inicia polling para detectar banho ativo (sensor de fluxo) quando em idle ou waiting
  useEffect(() => {
    if (phase === 'idle' || phase === 'waiting') {
      // Verifica imediatamente
      checkForActiveShower();
      
      // Configura polling a cada 2 segundos para resposta rápida ao sensor
      sessionPollRef.current = setInterval(checkForActiveShower, STATUS_CHECK_INTERVAL);
    } else {
      // Para o polling quando não está em idle/waiting
      if (sessionPollRef.current) {
        clearInterval(sessionPollRef.current);
        sessionPollRef.current = null;
      }
    }
    
    return () => {
      if (sessionPollRef.current) {
        clearInterval(sessionPollRef.current);
        sessionPollRef.current = null;
      }
    };
  }, [phase, checkForActiveShower]);

  // Sincroniza banho pendente do servidor (finalizado externamente)
  const handleSyncPendingShower = useCallback(async () => {
    setIsSyncing(true);
    
    try {
      const response = await showerApi.getLastShower();
      
      if (response.success && response.data?.temDados) {
        const lastShower = response.data;
        
        // Verifica se os dados necessários estão presentes
        if (!lastShower.startTime || !lastShower.endTime) {
          Alert.alert('Erro', 'Dados incompletos do banho');
          setHasPendingShower(false);
          return;
        }
        
        // Converte para formato HistoryData
        const historyData: Omit<HistoryData, 'id'> = {
          startDate: lastShower.startTime,
          endDate: lastShower.endTime,
          qtdLiters: lastShower.liters ?? 0,
          temperatures: lastShower.temperatures ?? [],
        };
        
        // Salva no histórico local
        await addShower(historyData);
        
        // Confirma recebimento no servidor
        await showerApi.confirmLastShower();
        
        setHasPendingShower(false);
        Alert.alert('Sucesso', 'Banho sincronizado com sucesso!');
      } else {
        Alert.alert('Info', 'Nenhum banho pendente para sincronizar');
        setHasPendingShower(false);
      }
    } catch (error) {
      console.error('Erro ao sincronizar banho pendente:', error);
      Alert.alert('Erro', 'Não foi possível sincronizar o banho');
    } finally {
      setIsSyncing(false);
    }
  }, [addShower]);

  // ============================================
  // FASE 1: IDLE - Configuração de Temperatura
  // ============================================
  
  const handleSetTemperature = async () => {
    setIsSettingTemp(true);
    setConnectionError(null);
    
    try {
      const response = await showerApi.setTemperature(targetTemperature);
      
      if (response.success) {
        setTemperatureSet(true);
        setPhase('waiting');
      } else {
        setConnectionError(response.error || 'Erro ao definir temperatura');
      }
    } catch (error) {
      setConnectionError('Erro de conexão com o hardware');
    } finally {
      setIsSettingTemp(false);
    }
  };

  // ============================================
  // FASE 2: SHOWERING - Banho em andamento
  // ============================================

  const startTemperaturePolling = useCallback(() => {
    // Marca que estamos monitorando um banho
    isMonitoringShower.current = true;
    
    // Busca temperatura inicial
    fetchTemperatureRef.current?.();
    
    // Polling a cada 5 segundos (usa ref para sempre ter função atualizada)
    temperatureIntervalRef.current = setInterval(() => {
      fetchTemperatureRef.current?.();
    }, POLLING_INTERVAL);
  }, []);

  // Finaliza banho quando detecta que foi parado externamente (pelo sensor de fluxo)
  const handleShowerEndExternal = useCallback(async () => {
    // Para o monitoramento
    isMonitoringShower.current = false;
    
    // Para o polling de temperatura
    if (temperatureIntervalRef.current) {
      clearInterval(temperatureIntervalRef.current);
      temperatureIntervalRef.current = null;
    }
    
    // NÃO chama showerApi.stopShower() pois já foi parado pelo sensor
    
    // Para o cronômetro
    timer.stop();
    
    // Busca dados do último banho para obter litros
    const lastShowerResponse = await showerApi.getLastShower();
    const totalLiters = lastShowerResponse.success && lastShowerResponse.data?.temDados
      ? lastShowerResponse.data.liters ?? 0
      : 0;
    
    // Calcula média de temperatura
    const avgTemp = temperatureReadings.length > 0
      ? temperatureReadings.reduce((sum, r) => sum + r.temperature, 0) / temperatureReadings.length
      : 0;
    
    const endTime = new Date();
    
    // Cria resumo
    setSummary({
      duration: timer.seconds,
      averageTemperature: Math.round(avgTemp * 10) / 10,
      totalLiters,
      temperatureReadings,
      startTime: startTime!,
      endTime,
    });
    
    // Muda para fase finalizada
    setPhase('finished');
    
    // Salva no histórico
    saveToHistory(endTime, totalLiters, avgTemp);
  }, [timer, temperatureReadings, startTime]);

  const fetchTemperature = useCallback(async () => {
    // Agora usa /banho/status que retorna temperaturaAtual
    const response = await showerApi.getSessionStatus();
    
    console.log('[POLL] Status:', response.data?.banhoAtivo, 'Tempo:', response.data?.tempoDecorrido, 'Monitoring:', isMonitoringShower.current);
    
    if (response.success && response.data) {
      // Verifica se o banho foi finalizado externamente (pelo Heltec)
      if (!response.data.banhoAtivo && isMonitoringShower.current) {
        console.log('[APP] Banho finalizado externamente, encerrando...');
        isMonitoringShower.current = false;
        handleShowerEndExternal();
        return;
      }
      
      // Sincroniza o cronômetro com o servidor
      if (response.data.banhoAtivo && response.data.tempoDecorrido > 0) {
        timer.setSeconds(response.data.tempoDecorrido);
      }
      
      const temp = response.data.temperaturaAtual;
      setCurrentTemperature(temp);
      
      // Registra a leitura (horário local)
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
      
      setTemperatureReadings(prev => [
        ...prev,
        { date: dateStr, temperature: Math.round(temp) }
      ]);
    }
  }, [handleShowerEndExternal, timer]);

  // Atualiza a ref sempre que fetchTemperature mudar
  fetchTemperatureRef.current = fetchTemperature;

  // Finaliza o banho automaticamente quando atinge o limite de tempo
  useEffect(() => {
    if (phase === 'showering' && goals.timeLimit > 0 && !autoStopTriggeredRef.current) {
      if (timer.seconds >= goals.timeLimit) {
        autoStopTriggeredRef.current = true;
        handleShowerEnd();
      }
    }
  }, [timer.seconds, phase, goals.timeLimit]);

  const handleShowerEnd = useCallback(async () => {
    // Para o monitoramento
    isMonitoringShower.current = false;
    
    // Para o polling de temperatura
    if (temperatureIntervalRef.current) {
      clearInterval(temperatureIntervalRef.current);
      temperatureIntervalRef.current = null;
    }
    
    // Chama endpoint para parar o banho no hardware (retorna litros)
    const stopResponse = await showerApi.stopShower();
    const totalLiters = stopResponse.success && stopResponse.data
      ? stopResponse.data.liters
      : 0;
    
    // Para o cronômetro
    timer.stop();
    
    // Calcula média de temperatura
    const avgTemp = temperatureReadings.length > 0
      ? temperatureReadings.reduce((sum, r) => sum + r.temperature, 0) / temperatureReadings.length
      : 0;
    
    const endTime = new Date();
    
    // Cria resumo
    setSummary({
      duration: timer.seconds,
      averageTemperature: Math.round(avgTemp * 10) / 10,
      totalLiters,
      temperatureReadings,
      startTime: startTime!,
      endTime,
    });
    
    // Muda para fase finalizada
    setPhase('finished');
    
    // Salva no histórico
    saveToHistory(endTime, totalLiters, avgTemp);
  }, [timer, temperatureReadings, startTime]);

  const saveToHistory = async (endTime: Date, totalLiters: number, avgTemp: number) => {
    if (!startTime) return;
    
    // Formata data no horário local (não UTC)
    const formatDateLocal = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      const seconds = String(date.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    };
    
    const newShower = {
      id: 0, // ID será gerado automaticamente pelo Context
      startDate: formatDateLocal(startTime),
      endDate: formatDateLocal(endTime),
      qtdLiters: parseFloat(totalLiters.toFixed(2)),
      temperatures: temperatureReadings,
    };
    
    // Salva no histórico via Context (AsyncStorage)
    const saved = await addShower(newShower);
    if (saved) {
      console.log('Banho salvo no histórico:', saved);
    } else {
      console.error('Erro ao salvar banho no histórico');
    }
  };

  // ============================================
  // FASE 4: FINISHED - Resumo do banho
  // ============================================
  
  const handleNewShower = () => {
    timer.reset();
    setSummary(null);
    setCurrentTemperature(0);
    setTemperatureReadings([]);
    setStartTime(null);
    setApproachingEndAlertTriggered(false);
    setIsApproachingEnd(false);
    autoStopTriggeredRef.current = false;
    setTemperatureSet(false);
    setPhase('idle');
  };

  // ============================================
  // Funções auxiliares para desenvolvimento/teste
  // ============================================
  
  // Formata horário para exibição (HH:MM)
  const formatHour = (date: Date | null) => {
    if (!date) return '--:--';
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  // ============================================
  // RENDERIZAÇÃO
  // ============================================

  const renderIdlePhase = () => (
    <ScrollView 
      style={{ flex: 1 }}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.phaseContentCentered}>
        {/* Card de banho pendente para sincronização */}
        {hasPendingShower && (
          <View style={[styles.externalShowerCard, { backgroundColor: colorScheme === 'dark' ? '#3a2a1a' : '#fff3e0' }]}>
            <View style={styles.externalShowerHeader}>
              <Ionicons name="cloud-download" size={24} color="#FF9800" />
              <ThemedText type="subtitle" color="#FF9800" style={styles.externalShowerTitle}>
                Banho Pendente
              </ThemedText>
            </View>
            
            <ThemedText color={colors.icon} style={styles.externalShowerSource}>
              Um banho finalizado aguarda sincronização
            </ThemedText>
            
            <TouchableOpacity
              style={[styles.syncButton, { backgroundColor: '#FF9800' }]}
              onPress={handleSyncPendingShower}
              disabled={isSyncing}
            >
              {isSyncing ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="refresh" size={20} color="#fff" />
                  <Text style={styles.syncButtonText}>Atualizar</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      
        <View style={styles.iconContainer}>
          <Ionicons name="water" size={60} color={colors.tint} />
        </View>
        
        <ThemedText type="title" color={colors.text} style={styles.title}>
          Configurar Banho
        </ThemedText>
        
        <ThemedText color={colors.text} style={styles.subtitle}>
          Defina a temperatura e abra o chuveiro
        </ThemedText>
        
        <View style={styles.temperatureDisplay}>
          <ThemedText type="title" color={colors.tint} style={styles.temperatureValue}>
            {targetTemperature}°C
          </ThemedText>
        </View>
        
        <View style={styles.sliderContainer}>
          <Text style={[styles.sliderLabel, { color: colors.icon }]}>20°C</Text>
          <Slider
            style={styles.slider}
            minimumValue={20}
            maximumValue={50}
            step={1}
            value={targetTemperature}
            onValueChange={(val) => {
              setTargetTemperature(val);
              setTemperatureSet(false);
            }}
            minimumTrackTintColor={colors.tint}
            maximumTrackTintColor={colors.icon}
            thumbTintColor={colors.tint}
          />
          <Text style={[styles.sliderLabel, { color: colors.icon }]}>50°C</Text>
        </View>
        
        {connectionError && (
          <Text style={styles.errorText}>{connectionError}</Text>
        )}
        
        <TouchableOpacity
          style={[styles.primaryButton, { backgroundColor: colors.tint }]}
          onPress={handleSetTemperature}
          disabled={isSettingTemp}
        >
          {isSettingTemp ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="thermometer" size={24} color="#fff" />
              <Text style={styles.buttonText}>Definir Temperatura</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  const renderWaitingPhase = () => (
    <ScrollView 
      style={{ flex: 1 }}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.phaseContentCentered}>
        <View style={styles.iconContainer}>
          <Ionicons name="water-outline" size={60} color={colors.tint} />
        </View>
        
        <ThemedText type="title" color={colors.text} style={styles.title}>
          Aguardando...
        </ThemedText>
        
        <ThemedText color={colors.icon} style={styles.subtitle}>
          Temperatura definida em {targetTemperature}°C
        </ThemedText>
        
        <View style={styles.waitingCard}>
          <ActivityIndicator size="large" color={colors.tint} />
          <ThemedText color={colors.text} style={styles.waitingMainText}>
            Abra o chuveiro para iniciar
          </ThemedText>
          <ThemedText color={colors.icon} style={styles.waitingSubText}>
            O banho será iniciado automaticamente quando o sensor detectar o fluxo de água
          </ThemedText>
        </View>
        
        <TouchableOpacity
          style={[styles.cancelWaitingButton, { borderColor: colors.icon }]}
          onPress={() => {
            setTemperatureSet(false);
            setPhase('idle');
          }}
        >
          <Ionicons name="arrow-back" size={20} color={colors.icon} />
          <Text style={[styles.cancelWaitingText, { color: colors.icon }]}>Voltar e reconfigurar</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  const renderShoweringPhase = () => (
    <ScrollView 
      style={{ flex: 1 }}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.phaseContentCentered}>
        <View style={styles.iconContainer}>
          <Ionicons name="water" size={50} color={isApproachingEnd ? '#e74c3c' : colors.tint} />
        </View>
        
        <ThemedText type="subtitle" color={colors.text} style={styles.statusText}>
          Banho em andamento
        </ThemedText>
        
        {/* Alerta de banho finalizando */}
        {isApproachingEnd && (
          <View style={styles.goalAlert}>
            <Ionicons name="warning" size={18} color="#e74c3c" />
            <Text style={styles.goalAlertText}>
              Finalizando em {Math.max(0, goals.timeLimit - timer.seconds)} segundos!
            </Text>
          </View>
        )}
        
        {/* Horário de início */}
        {startTime && (
          <ThemedText color={colors.icon} style={styles.startTimeText}>
            Iniciado às {formatHour(startTime)}
          </ThemedText>
        )}
        
        {/* Cronômetro */}
        <View style={styles.timerContainer}>
          <ThemedText type="title" color={isApproachingEnd ? '#e74c3c' : colors.tint} style={styles.timerText}>
            {timer.formatted}
          </ThemedText>
          {goals.timeLimit > 0 && (
            <ThemedText color={isApproachingEnd ? '#e74c3c' : colors.icon} style={styles.goalIndicator}>
              Restante: {formatTime(Math.max(0, goals.timeLimit - timer.seconds))}
            </ThemedText>
          )}
        </View>
        
        {/* Temperatura atual */}
        <View style={[styles.temperatureCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
          <Ionicons name="thermometer" size={28} color={getTemperatureColor(currentTemperature)} />
          <View style={styles.temperatureInfo}>
            <ThemedText color={colors.icon} style={styles.temperatureLabel}>
              Temperatura Atual
            </ThemedText>
            <ThemedText type="title" color={colors.text} style={styles.currentTemp}>
              {currentTemperature.toFixed(1)}°C
            </ThemedText>
          </View>
          <View style={styles.targetInfo}>
            <ThemedText color={colors.icon} style={styles.temperatureLabel}>
              Meta
            </ThemedText>
            <ThemedText type="subtitle" color={colors.tint}>
              {targetTemperature}°C
            </ThemedText>
          </View>
        </View>
        
        {/* Número de leituras */}
        <ThemedText color={colors.icon} style={styles.readingsCount}>
          {temperatureReadings.length} leituras de temperatura
        </ThemedText>
        
        {/* Informação sobre finalização automática */}
        {goals.timeLimit > 0 && (
          <ThemedText color={colors.icon} style={styles.autoStopInfo}>
            O banho será finalizado automaticamente ao atingir {formatTime(goals.timeLimit)}
          </ThemedText>
        )}
      </View>
    </ScrollView>
  );

  const renderFinishedPhase = () => {
    if (!summary) return null;
    
    return (
      <ScrollView 
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.phaseContentCentered}>
          <View style={styles.iconContainer}>
            <Ionicons name="checkmark-circle" size={70} color="#27ae60" />
          </View>
        
        <ThemedText type="title" color={colors.text} style={styles.title}>
          Banho Finalizado!
        </ThemedText>
        
        {/* Horários */}
        <ThemedText color={colors.icon} style={styles.timeRangeText}>
          {formatHour(summary.startTime)} - {formatHour(summary.endTime)}
        </ThemedText>
        
        {/* Resumo */}
        <View style={styles.summaryContainer}>
          <View style={[styles.summaryCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
            <Ionicons name="time" size={32} color={colors.tint} />
            <ThemedText color={colors.icon} style={styles.summaryLabel}>
              Duração
            </ThemedText>
            <ThemedText type="subtitle" color={colors.text}>
              {formatTime(summary.duration)}
            </ThemedText>
          </View>
          
          <View style={[styles.summaryCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
            <Ionicons name="thermometer" size={32} color="#e67e22" />
            <ThemedText color={colors.icon} style={styles.summaryLabel}>
              Temp. Média
            </ThemedText>
            <ThemedText type="subtitle" color={colors.text}>
              {summary.averageTemperature}°C
            </ThemedText>
          </View>
          
          <View style={[styles.summaryCard, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
            <Ionicons name="water" size={32} color="#3498db" />
            <ThemedText color={colors.icon} style={styles.summaryLabel}>
              Consumo
            </ThemedText>
            <ThemedText type="subtitle" color={colors.text}>
              {summary.totalLiters.toFixed(2)}L
            </ThemedText>
          </View>
        </View>
        
        <ThemedText color="#27ae60" style={styles.savedText}>
          Banho salvo no histórico
        </ThemedText>
        
        <TouchableOpacity
          style={[styles.primaryButton, { backgroundColor: colors.tint }]}
          onPress={handleNewShower}
        >
          <Ionicons name="add-circle" size={24} color="#fff" />
          <Text style={styles.buttonText}>Novo Banho</Text>
        </TouchableOpacity>
        </View>
      </ScrollView>
    );
  };

  const getTemperatureColor = (temp: number) => {
    if (temp < 30) return '#3498db'; // Frio - azul
    if (temp < 38) return '#27ae60'; // Morno - verde
    if (temp < 42) return '#e67e22'; // Quente - laranja
    return '#e74c3c'; // Muito quente - vermelho
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {phase === 'idle' && renderIdlePhase()}
      {phase === 'waiting' && renderWaitingPhase()}
      {phase === 'showering' && renderShoweringPhase()}
      {phase === 'finished' && renderFinishedPhase()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  phaseContainer: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  phaseContentCentered: {
    alignItems: 'center',
    width: '100%',
  },
  iconContainer: {
    marginBottom: 16,
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: 32,
    opacity: 0.7,
  },
  temperatureDisplay: {
    marginBottom: 16,
  },
  temperatureValue: {
    fontSize: 48,
    lineHeight: 60,
  },
  sliderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  slider: {
    flex: 1,
    height: 40,
  },
  sliderLabel: {
    fontSize: 14,
    width: 40,
    textAlign: 'center',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    gap: 8,
    width: '100%',
    maxWidth: 300,
  },
  buttonText: {
    color: '#000',
    fontSize: 18,
    fontWeight: '600',
  },
  secondaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    borderWidth: 2,
    marginTop: 16,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  cancelButton: {
    paddingVertical: 12,
    marginTop: 16,
  },
  cancelButtonText: {
    fontSize: 16,
  },
  waitingBox: {
    alignItems: 'center',
    padding: 32,
    marginBottom: 32,
  },
  waitingText: {
    marginTop: 16,
    textAlign: 'center',
    fontSize: 16,
  },
  errorText: {
    color: '#e74c3c',
    marginBottom: 16,
    textAlign: 'center',
  },
  statusText: {
    marginBottom: 4,
  },
  goalAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(231, 76, 60, 0.15)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 8,
    marginBottom: 8,
  },
  goalAlertText: {
    color: '#e74c3c',
    fontSize: 14,
    fontWeight: '600',
  },
  goalIndicator: {
    fontSize: 14,
    marginTop: 4,
  },
  autoStopInfo: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 16,
    opacity: 0.7,
  },
  startTimeText: {
    fontSize: 14,
    marginBottom: 16,
  },
  timeRangeText: {
    fontSize: 16,
    marginBottom: 8,
  },
  timerContainer: {
    marginBottom: 20,
  },
  timerText: {
    fontSize: 56,
    lineHeight: 70,
  },
  temperatureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    width: '100%',
    maxWidth: 340,
    marginBottom: 12,
  },
  temperatureInfo: {
    flex: 1,
    marginLeft: 16,
  },
  temperatureLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  currentTemp: {
    fontSize: 28,
  },
  targetInfo: {
    alignItems: 'flex-end',
  },
  readingsCount: {
    marginBottom: 16,
    fontSize: 14,
  },
  stopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
  },
  summaryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    marginVertical: 32,
  },
  summaryCard: {
    alignItems: 'center',
    padding: 20,
    borderRadius: 16,
    width: 100,
  },
  summaryLabel: {
    fontSize: 11,
    marginTop: 8,
    marginBottom: 4,
    textAlign: 'center',
  },
  savedText: {
    marginBottom: 24,
    fontSize: 14,
    fontWeight: '500',
  },
  waitingForFlowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  waitingForFlowText: {
    fontSize: 14,
  },
  waitingCard: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: 16,
    gap: 16,
    width: '100%',
    marginBottom: 24,
  },
  waitingMainText: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 8,
  },
  waitingSubText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  cancelWaitingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  cancelWaitingText: {
    fontSize: 15,
    fontWeight: '500',
  },
  // Estilos para card de banho externo
  externalShowerCard: {
    width: '100%',
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  externalShowerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  externalShowerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  externalShowerSource: {
    fontSize: 13,
    marginBottom: 16,
  },
  externalShowerInfo: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  externalShowerStat: {
    alignItems: 'center',
  },
  externalShowerLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  externalShowerValue: {
    fontSize: 24,
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
  },
  syncButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
