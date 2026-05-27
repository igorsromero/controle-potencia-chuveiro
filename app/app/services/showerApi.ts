/**
 * Serviço de API para comunicação com o hardware do chuveiro (ESP32/Arduino)
 * 
 * ENDPOINTS CONFIGURADOS:
 * 
 * ESP-01 Principal (192.168.1.86):
 * - GET /banho/iniciar?temp={valor}&by={origem} → Inicia banho
 * - GET /banho/status → Status em tempo real (temperaturaAtual, tempoDecorrido, etc)
 * - GET /banho/parar → Finaliza banho
 * - GET /banho/ultimo → Dados do último banho (para sync)
 * - GET /banho/confirmar → Confirma sincronização
 * 
 * Sensor de Fluxo (192.168.1.87) - FUTURO:
 * - GET / → { "flowDetected": boolean, "liters": number }
 */

// ============================================================================
// CONFIGURAÇÃO DOS DISPOSITIVOS
// ============================================================================

// ESP32 do sensor de temperatura
const TEMPERATURE_DEVICE_IP = '10.137.226.231';
const TEMPERATURE_BASE_URL = `http://${TEMPERATURE_DEVICE_IP}`;

// ESP32 do sensor de fluxo de água
const FLOW_DEVICE_IP = '10.137.226.231';
const FLOW_BASE_URL = `http://${FLOW_DEVICE_IP}`;

// Timeout para requisições (ms) - aumentado para redes lentas
const REQUEST_TIMEOUT = 10000;

export interface ShowerStatus {
  isOn: boolean;
  flowDetected: boolean;
}

export interface TemperatureReading {
  current: number;
  target: number;
}

export interface ConsumptionData {
  liters: number;
}

// Interface para banhos pendentes (salvos no ESP32)
export interface PendingShower {
  id: number;                    // ID único no ESP32
  startTime: string;             // ISO timestamp
  endTime: string;               // ISO timestamp
  avgTemperature: number;        // Temperatura média
  liters: number;                // Total de litros
  temperatures: Array<{          // Leituras de temperatura
    date: string;
    temperature: number;
  }>;
}

// Interface para o último banho (sem SPIFFS - apenas RAM)
export interface LastShowerData {
  temDados: boolean;
  startTime?: string;
  endTime?: string;
  avgTemperature?: number;
  liters?: number;
  temperatures?: Array<{
    date: string;
    temperature: number;
  }>;
}

// Interface para status do banho em tempo real
export interface ShowerSessionStatus {
  banhoAtivo: boolean;
  tempoDecorrido: number;        // Em segundos
  temperaturaAlvo: number;
  temperaturaAtual: number;
  iniciadoPor: 'app' | 'heltec' | '';
  inicioISO: string;             // ISO timestamp do início
  temBanhoPendente: boolean;     // Se há banho aguardando sync
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Função auxiliar para fazer requisições com timeout
 */
async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeout: number = REQUEST_TIMEOUT
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
}

/**
 * Verifica o status do chuveiro via sensor de fluxo
 * Endpoint: http://192.168.1.87/
 */
export async function getShowerStatus(): Promise<ApiResponse<ShowerStatus>> {
  try {
    const response = await fetchWithTimeout(`${FLOW_BASE_URL}/`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    // Adapta resposta do ESP32 para o formato esperado
    return { 
      success: true, 
      data: {
        isOn: data.flowDetected ?? data.flow ?? false,
        flowDetected: data.flowDetected ?? data.flow ?? false,
      }
    };
  } catch (error) {
    console.error('Erro ao obter status do chuveiro:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

// ============================================================================
// FUNÇÕES LEGADAS (não usadas - temperatura agora vem de /banho/status)
// ============================================================================

/**
 * @deprecated Usar showerApi.getSessionStatus() que retorna temperaturaAtual
 * Obtém a temperatura atual do sensor
 * Endpoint: http://192.168.1.86/temperatura/atual
 */
export async function getCurrentTemperature(): Promise<ApiResponse<TemperatureReading>> {
  // Agora a temperatura vem de /banho/status
  const response = await getShowerSessionStatus();
  if (response.success && response.data) {
    return {
      success: true,
      data: {
        current: response.data.temperaturaAtual,
        target: response.data.temperaturaAlvo,
      }
    };
  }
  return { success: false, error: response.error };
}

/**
 * Define a temperatura desejada no hardware (sem iniciar o banho).
 * O banho será iniciado automaticamente pelo sensor de fluxo.
 * Endpoint: http://192.168.1.86/temperatura/{valor}
 */
export async function setTargetTemperature(temperature: number): Promise<ApiResponse<void>> {
  try {
    const url = `${TEMPERATURE_BASE_URL}/temperatura/${temperature}`;
    console.log('[API] Definindo temperatura:', url);

    const response = await fetchWithTimeout(url);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return { success: true };
  } catch (error) {
    console.error('Erro ao definir temperatura:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

/**
 * Obtém o consumo de água do sensor de fluxo
 * Endpoint: http://192.168.1.87/
 */
export async function getWaterConsumption(): Promise<ApiResponse<ConsumptionData>> {
  try {
    const response = await fetchWithTimeout(`${FLOW_BASE_URL}/`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    return { 
      success: true, 
      data: {
        liters: data.liters ?? data.totalLiters ?? 0,
      }
    };
  } catch (error) {
    console.error('Erro ao obter consumo de água:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

/**
 * Reseta o contador de consumo de água (chamar antes de iniciar um novo banho)
 * Endpoint: http://192.168.1.87/reset (ajuste conforme seu ESP32)
 */
export async function resetConsumption(): Promise<ApiResponse<void>> {
  try {
    const response = await fetchWithTimeout(`${FLOW_BASE_URL}/reset`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return { success: true };
  } catch (error) {
    console.error('Erro ao resetar consumo:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

// ============================================================================
// SINCRONIZAÇÃO DE BANHOS OFFLINE
// ============================================================================

/**
 * Busca banhos que foram feitos pelo hardware e ainda não sincronizados com o app
 * Endpoint: http://192.168.1.86/banhos/pendentes
 */
export async function getPendingShowers(): Promise<ApiResponse<PendingShower[]>> {
  try {
    const response = await fetchWithTimeout(`${TEMPERATURE_BASE_URL}/banhos/pendentes`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    return { 
      success: true, 
      data: data.pendentes ?? data.showers ?? data ?? []
    };
  } catch (error) {
    console.error('Erro ao buscar banhos pendentes:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

/**
 * Confirma que os banhos foram sincronizados (ESP32 pode limpar da memória)
 * Endpoint: http://192.168.1.86/banhos/confirmar
 */
export async function confirmShowerSync(showerIds: number[]): Promise<ApiResponse<void>> {
  try {
    const response = await fetchWithTimeout(
      `${TEMPERATURE_BASE_URL}/banhos/confirmar`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ids: showerIds }),
      }
    );
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return { success: true };
  } catch (error) {
    console.error('Erro ao confirmar sincronização:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

/**
 * Busca o status completo do sistema (incluindo se há banhos pendentes)
 * Endpoint: http://192.168.1.86/status
 */
export async function getFullStatus(): Promise<ApiResponse<{
  targetTemperature: number;
  currentTemperature: number;
  flowDetected: boolean;
  isShowerActive: boolean;
  lastSetBy: 'app' | 'keypad';
  pendingCount: number;
}>> {
  try {
    const response = await fetchWithTimeout(`${TEMPERATURE_BASE_URL}/status`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    return { 
      success: true, 
      data: {
        targetTemperature: data.targetTemperature ?? data.target ?? 38,
        currentTemperature: data.currentTemperature ?? data.current ?? 0,
        flowDetected: data.flowDetected ?? false,
        isShowerActive: data.isShowerActive ?? data.flowDetected ?? false,
        lastSetBy: data.lastSetBy ?? 'keypad',
        pendingCount: data.pendingCount ?? 0,
      }
    };
  } catch (error) {
    console.error('Erro ao buscar status completo:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

// ============================================================================
// CONTROLE DE BANHO (via botão)
// ============================================================================

/**
 * Inicia o banho no hardware
 * Endpoint: http://192.168.1.86/banho/iniciar?temp={valor}&by={origem}
 * @param temperature - Temperatura alvo
 * @param initiatedBy - Quem iniciou ('app' ou 'heltec')
 */
export async function startShowerOnHardware(
  temperature: number,
  initiatedBy: 'app' | 'heltec' = 'app'
): Promise<ApiResponse<void>> {
  try {
    const url = `${TEMPERATURE_BASE_URL}/banho/iniciar?temp=${temperature}&by=${initiatedBy}`;
    console.log('[API] Iniciando banho:', url);
    
    const response = await fetchWithTimeout(url);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return { success: true };
  } catch (error) {
    console.error('Erro ao iniciar banho no hardware:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

/**
 * Para o banho no hardware
 * Endpoint: http://192.168.1.86/banho/parar
 * Retorna: {"status":"banho_finalizado","litros":X.XX}
 */
export async function stopShowerOnHardware(): Promise<ApiResponse<ConsumptionData>> {
  try {
    const response = await fetchWithTimeout(`${TEMPERATURE_BASE_URL}/banho/parar`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    return { 
      success: true,
      data: {
        liters: data.litros ?? 0,
      },
    };
  } catch (error) {
    console.error('Erro ao parar banho no hardware:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

/**
 * Obtém o status do banho em tempo real
 * Usado para sincronização entre app e hardware
 * Endpoint: http://192.168.1.86/banho/status
 */
export async function getShowerSessionStatus(): Promise<ApiResponse<ShowerSessionStatus>> {
  try {
    const response = await fetchWithTimeout(`${TEMPERATURE_BASE_URL}/banho/status`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    return { 
      success: true, 
      data: {
        banhoAtivo: data.banhoAtivo ?? false,
        tempoDecorrido: data.tempoDecorrido ?? 0,
        temperaturaAlvo: data.temperaturaAlvo ?? 38,
        temperaturaAtual: data.temperaturaAtual ?? 0,
        iniciadoPor: data.iniciadoPor ?? '',
        inicioISO: data.inicioISO ?? '',
        temBanhoPendente: data.temBanhoPendente ?? false,
      }
    };
  } catch (error) {
    console.error('Erro ao obter status do banho:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

/**
 * Obtém dados do último banho finalizado (aguardando sync)
 * Endpoint: http://192.168.1.86/banho/ultimo
 */
export async function getLastShower(): Promise<ApiResponse<LastShowerData>> {
  try {
    const response = await fetchWithTimeout(`${TEMPERATURE_BASE_URL}/banho/ultimo`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    return { 
      success: true, 
      data: {
        temDados: data.temDados ?? false,
        startTime: data.startTime,
        endTime: data.endTime,
        avgTemperature: data.avgTemperature,
        liters: data.liters ?? 0,
        temperatures: data.temperatures ?? [],
      }
    };
  } catch (error) {
    console.error('Erro ao obter último banho:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

/**
 * Confirma que o app recebeu os dados do último banho
 * ESP-01 limpa os dados da RAM após confirmação
 * Endpoint: http://192.168.1.86/banho/confirmar
 */
export async function confirmLastShower(): Promise<ApiResponse<void>> {
  try {
    const response = await fetchWithTimeout(`${TEMPERATURE_BASE_URL}/banho/confirmar`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return { success: true };
  } catch (error) {
    console.error('Erro ao confirmar recebimento:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro desconhecido' 
    };
  }
}

// ============================================================================
// MODO DE SIMULAÇÃO (para desenvolvimento sem hardware)
// ============================================================================

let mockFlowDetected = false;
let mockCurrentTemp = 25;
let mockTargetTemp = 38;
let mockLitersUsed = 0;
let mockShowerStartTime: Date | null = null;

/**
 * Simula o início do banho (use durante desenvolvimento)
 */
export function mockStartShower(): void {
  mockFlowDetected = true;
  mockCurrentTemp = mockTargetTemp - 5;
  mockLitersUsed = 0;
  mockShowerStartTime = new Date();
}

/**
 * Simula o fim do banho (use durante desenvolvimento)
 */
export function mockStopShower(): void {
  mockFlowDetected = false;
  if (mockShowerStartTime) {
    const durationMinutes = (Date.now() - mockShowerStartTime.getTime()) / 60000;
    mockLitersUsed = Math.round(durationMinutes * 9.5); // ~9.5 litros/minuto
  }
}

/**
 * Versão mock de startShowerOnHardware para desenvolvimento
 */
export async function mockStartShowerOnHardware(
  temperature: number,
  initiatedBy: 'app' | 'heltec' = 'app'
): Promise<ApiResponse<void>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  mockTargetTemp = temperature;
  mockStartShower();
  console.log(`[MOCK] Banho iniciado - temp: ${temperature}°C, by: ${initiatedBy}`);
  return { success: true };
}

/**
 * Versão mock de stopShowerOnHardware para desenvolvimento
 */
export async function mockStopShowerOnHardware(): Promise<ApiResponse<ConsumptionData>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const liters = mockLitersUsed;
  mockStopShower();
  console.log('[MOCK] Banho parado, litros:', liters);
  return { success: true, data: { liters } };
}

/**
 * Versão mock de getShowerSessionStatus para desenvolvimento
 */
export async function getMockShowerSessionStatus(): Promise<ApiResponse<ShowerSessionStatus>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const tempoDecorrido = mockShowerStartTime 
    ? Math.floor((Date.now() - mockShowerStartTime.getTime()) / 1000)
    : 0;
  
  return {
    success: true,
    data: {
      banhoAtivo: mockFlowDetected,
      tempoDecorrido,
      temperaturaAlvo: mockTargetTemp,
      temperaturaAtual: mockCurrentTemp,
      iniciadoPor: mockFlowDetected ? 'app' : '',
      inicioISO: mockShowerStartTime ? mockShowerStartTime.toISOString() : '',
      temBanhoPendente: mockLastShowerData !== null,
    }
  };
}

// Dados do último banho mock (para desenvolvimento)
let mockLastShowerData: LastShowerData | null = null;

/**
 * Versão mock de getLastShower para desenvolvimento
 */
export async function getMockLastShower(): Promise<ApiResponse<LastShowerData>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  
  if (!mockLastShowerData) {
    return { success: true, data: { temDados: false } };
  }
  
  return { success: true, data: mockLastShowerData };
}

/**
 * Versão mock de confirmLastShower para desenvolvimento
 */
export async function mockConfirmLastShower(): Promise<ApiResponse<void>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  mockLastShowerData = null;
  console.log('[MOCK] Último banho confirmado e limpo');
  return { success: true };
}

/**
 * Simula a finalização de um banho (salva em mockLastShowerData)
 */
export function mockSaveLastShower(): void {
  if (!mockShowerStartTime) return;
  
  const endTime = new Date();
  const duration = Math.floor((endTime.getTime() - mockShowerStartTime.getTime()) / 1000);
  
  mockLastShowerData = {
    temDados: true,
    startTime: mockShowerStartTime.toISOString(),
    endTime: endTime.toISOString(),
    avgTemperature: mockCurrentTemp,
    liters: Math.round(duration / 60 * 9.5),
    temperatures: [
      { date: mockShowerStartTime.toISOString(), temperature: mockCurrentTemp - 5 },
      { date: endTime.toISOString(), temperature: mockCurrentTemp },
    ],
  };
  console.log('[MOCK] Banho salvo para sync:', mockLastShowerData);
}

/**
 * Versão mock do getShowerStatus para desenvolvimento
 */
export async function getMockShowerStatus(): Promise<ApiResponse<ShowerStatus>> {
  // Simula latência de rede
  await new Promise(resolve => setTimeout(resolve, 100));
  
  return {
    success: true,
    data: {
      isOn: mockFlowDetected,
      flowDetected: mockFlowDetected,
    }
  };
}

/**
 * Versão mock do getCurrentTemperature para desenvolvimento
 */
export async function getMockCurrentTemperature(): Promise<ApiResponse<TemperatureReading>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // Simula variação de temperatura
  if (mockFlowDetected) {
    // Temperatura vai gradualmente para o target
    if (mockCurrentTemp < mockTargetTemp) {
      mockCurrentTemp += Math.random() * 2;
      if (mockCurrentTemp > mockTargetTemp) mockCurrentTemp = mockTargetTemp;
    }
    // Adiciona pequena variação aleatória
    mockCurrentTemp += (Math.random() - 0.5) * 0.5;
  }
  
  return {
    success: true,
    data: {
      current: Math.round(mockCurrentTemp * 10) / 10,
      target: mockTargetTemp,
    }
  };
}

/**
 * Versão mock do setTargetTemperature para desenvolvimento
 */
export async function setMockTargetTemperature(temperature: number): Promise<ApiResponse<void>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  mockTargetTemp = temperature;
  return { success: true };
}

/**
 * Versão mock do getWaterConsumption para desenvolvimento
 */
export async function getMockWaterConsumption(): Promise<ApiResponse<ConsumptionData>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  
  return {
    success: true,
    data: {
      liters: mockLitersUsed,
    }
  };
}

// Mock para banhos pendentes (simulando banhos feitos pelo hardware)
let mockPendingShowers: PendingShower[] = [];
let mockPendingIdCounter = 1;

/**
 * Adiciona um banho mock aos pendentes (simula banho feito pelo hardware)
 */
export function mockAddPendingShower(): void {
  const startTime = new Date(Date.now() - 600000); // 10 min atrás
  const endTime = new Date(Date.now() - 60000);    // 1 min atrás
  
  mockPendingShowers.push({
    id: mockPendingIdCounter++,
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    avgTemperature: 35 + Math.random() * 5,
    liters: Math.round(50 + Math.random() * 30),
    temperatures: [
      { date: startTime.toISOString(), temperature: 34 },
      { date: new Date(startTime.getTime() + 120000).toISOString(), temperature: 36 },
      { date: new Date(startTime.getTime() + 240000).toISOString(), temperature: 37 },
      { date: endTime.toISOString(), temperature: 38 },
    ],
  });
}

/**
 * Versão mock do getPendingShowers
 */
export async function getMockPendingShowers(): Promise<ApiResponse<PendingShower[]>> {
  await new Promise(resolve => setTimeout(resolve, 200));
  
  return {
    success: true,
    data: [...mockPendingShowers],
  };
}

/**
 * Versão mock do confirmShowerSync
 */
export async function mockConfirmShowerSync(showerIds: number[]): Promise<ApiResponse<void>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  
  mockPendingShowers = mockPendingShowers.filter(s => !showerIds.includes(s.id));
  
  return { success: true };
}

/**
 * Versão mock do getFullStatus
 */
export async function getMockFullStatus(): Promise<ApiResponse<{
  targetTemperature: number;
  currentTemperature: number;
  flowDetected: boolean;
  isShowerActive: boolean;
  lastSetBy: 'app' | 'keypad';
  pendingCount: number;
}>> {
  await new Promise(resolve => setTimeout(resolve, 100));
  
  return {
    success: true,
    data: {
      targetTemperature: mockTargetTemp,
      currentTemperature: mockCurrentTemp,
      flowDetected: mockFlowDetected,
      isShowerActive: mockFlowDetected,
      lastSetBy: 'app',
      pendingCount: mockPendingShowers.length,
    }
  };
}

// ============================================================================
// API UNIFICADA (alterne entre real e mock)
// ============================================================================

// Configuração de simulação
// USE_MOCK_FLOW = true  → Simula sensor de fluxo (use botões [DEV] no app)
// USE_MOCK_TEMP = false → Usa ESP32 real para temperatura
const USE_MOCK_FLOW = true;   // Ative para simular fluxo de água
const USE_MOCK_TEMP = false;   // true = mock (sem hardware), false = ESP32 real (192.168.1.86)

export const showerApi = {
  // Fluxo: usa mock ou real (FUTURO - quando tiver sensor)
  getStatus: USE_MOCK_FLOW ? getMockShowerStatus : getShowerStatus,
  getConsumption: USE_MOCK_FLOW ? getMockWaterConsumption : getWaterConsumption,
  
  // Temperatura
  getTemperature: USE_MOCK_TEMP ? getMockCurrentTemperature : getCurrentTemperature,
  setTemperature: USE_MOCK_TEMP ? setMockTargetTemperature : setTargetTemperature,
  
  // Controle de banho (endpoints principais)
  startShower: USE_MOCK_TEMP ? mockStartShowerOnHardware : startShowerOnHardware,
  stopShower: USE_MOCK_TEMP ? mockStopShowerOnHardware : stopShowerOnHardware,
  
  // Status do banho em tempo real - PRINCIPAL (retorna temperaturaAtual)
  getSessionStatus: USE_MOCK_TEMP ? getMockShowerSessionStatus : getShowerSessionStatus,
  
  // Último banho (sem SPIFFS - apenas RAM)
  getLastShower: USE_MOCK_TEMP ? getMockLastShower : getLastShower,
  confirmLastShower: USE_MOCK_TEMP ? mockConfirmLastShower : confirmLastShower,
  
  // Sincronização de banhos pendentes (legado - mantido por compatibilidade)
  getPendingShowers: USE_MOCK_TEMP ? getMockPendingShowers : getPendingShowers,
  confirmSync: USE_MOCK_TEMP ? mockConfirmShowerSync : confirmShowerSync,
  getFullStatus: USE_MOCK_TEMP ? getMockFullStatus : getFullStatus,
  
  // Funções de mock para controle manual durante desenvolvimento
  mockStart: mockStartShower,
  mockStop: mockStopShower,
  mockSaveLastShower: mockSaveLastShower, // Salva último banho para sync
  mockAddPendingShower: mockAddPendingShower, // Simula banho feito pelo hardware
};
