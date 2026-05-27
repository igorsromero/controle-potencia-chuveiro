# Sistema de Sincronização ESP-01 ↔ App

## Arquitetura Real

```
┌─────────────────┐   HTTP    ┌─────────────────┐  Serial   ┌─────────────────┐
│   Heltec V2     │──────────►│    ESP-01       │◄─────────►│   Arduino UNO   │
│  (ESP32)        │           │  192.168.1.86   │ SET_TEMP: │  Sensor DS18B20 │
│  Teclado+Display│◄──────────│  WebServer      │ VALOR_TEMP│                 │
└─────────────────┘           └─────────────────┘           └─────────────────┘
                                      ▲
                                      │ HTTP
                                      ▼
                               ┌─────────────────┐
                               │   App Mobile    │
                               │  (React Native) │
                               └─────────────────┘
```

## Armazenamento: RAM-only (sem SPIFFS)

O ESP-01 **não usa SPIFFS**. Apenas o último banho finalizado fica na RAM até o app confirmar:

```
┌───────────────────────────────────────────────────────┐
│                    ESP-01 (RAM)                       │
├───────────────────────────────────────────────────────┤
│  Variáveis do banho atual:                            │
│  - banhoAtivo, banhoStartTime, temperaturaAlvo        │
│  - iniciadoPor ("app" | "heltec")                     │
│  - ultimasTemperaturas[] (até 360 leituras)           │
├───────────────────────────────────────────────────────┤
│  Variáveis do último banho (pendente sync):           │
│  - temBanhoPendente (true/false)                      │
│  - ultimoBanhoStartTime, ultimoBanhoEndTime           │
│  - ultimoBanhoAvgTemp, ultimoBanhoTemps[]             │
└───────────────────────────────────────────────────────┘
```

**Limitações**:
- Se ESP-01 reiniciar antes do app sincronizar, dados são perdidos
- Apenas o último banho fica disponível (adequado para uso doméstico)

---

## Fluxos de Sincronização

### 1. Banho iniciado pelo Heltec (sem app)
```
1. Usuário digita temperatura no Heltec → GET /temperatura/{valor}
2. ESP-01 envia SET_TEMP:{valor} ao Arduino UNO via Serial
3. Usuário pressiona "Iniciar" no Heltec → GET /banho/iniciar?origem=heltec
4. ESP-01 começa gravação (banhoAtivo=true, iniciadoPor="heltec")
5. Durante banho: Arduino envia VALOR_TEMP:{temp} a cada 5s
6. Usuário finaliza no Heltec → GET /banho/finalizar
7. ESP-01 calcula média, salva na RAM (temBanhoPendente=true)
```

### 2. Banho iniciado pelo App
```
1. Usuário ajusta temperatura no app
2. App chama GET /temperatura/{valor}
3. App chama GET /banho/iniciar (iniciadoPor="app")
4. Durante banho: app faz polling em /banho/status
5. Usuário finaliza no app → GET /banho/finalizar
6. App já tem os dados localmente → salva no histórico
```

### 3. App detecta banho em andamento (coexistência)
```
1. App abre ou polling detecta banhoAtivo=true e iniciadoPor!="app"
2. Mostra card verde "Banho em Andamento" com cronômetro
3. Usuário pode clicar "Acompanhar Banho" para sincronizar
4. App entra na fase showering e acompanha o banho
```

### 4. Sincronização de Banho Pendente (novo!)
```
1. Polling em /banho/status retorna temBanhoPendente=true
2. App mostra card laranja "Banho Pendente"
3. Usuário clica "Atualizar"
4. App chama GET /banho/ultimo → recebe dados do banho
5. App converte para HistoryData e salva no AsyncStorage
6. App chama GET /banho/confirmar → servidor limpa RAM
7. Card desaparece, banho aparece no histórico
```

---

## Endpoints da API (ESP-01)

| Endpoint | Método | Descrição |
|----------|--------|-----------|
| `/temperatura/atual` | GET | Retorna temperatura atual e alvo |
| `/temperatura/{valor}` | GET | Define temperatura alvo (20-50) |
| `/banho/iniciar` | GET | Inicia gravação (?origem=heltec ou app) |
| `/banho/status` | GET | **Status em tempo real** + flag de pendente |
| `/banho/finalizar` | GET | Finaliza e salva na RAM |
| `/banho/ultimo` | GET | **Retorna dados do último banho** |
| `/banho/confirmar` | GET | **Limpa dados após app confirmar** |
| `/status` | GET | Status completo do sistema |

---

## Formatos de Resposta JSON

### GET /banho/status
```json
{
  "banhoAtivo": true,
  "tempoDecorrido": 185,
  "temperaturaAlvo": 38,
  "temperaturaAtual": 36.5,
  "iniciadoPor": "heltec",
  "temBanhoPendente": false
}
```

### GET /banho/ultimo (quando há dados)
```json
{
  "temDados": true,
  "startTime": "2026-03-31T10:30:00",
  "endTime": "2026-03-31T10:42:00",
  "avgTemperature": 38.5,
  "liters": 0,
  "temperatures": [
    { "date": "2026-03-31T10:30:10", "temperature": 35.2 },
    { "date": "2026-03-31T10:30:15", "temperature": 36.8 }
  ]
}
```

### GET /banho/ultimo (sem dados)
```json
{
  "temDados": false
}
```

### GET /banho/confirmar
```json
{
  "success": true,
  "message": "Dados limpos"
}
```

---

## Implementação no App

### Estados em shower.tsx
```typescript
const [hasPendingShower, setHasPendingShower] = useState(false);
const [isSyncing, setIsSyncing] = useState(false);
```

### Detecção no Polling (checkExternalShower)
```typescript
// Dentro do polling de /banho/status
if (response.data.temBanhoPendente) {
  setHasPendingShower(true);
}
```

### Função de Sincronização
```typescript
const handleSyncPendingShower = async () => {
  const response = await showerApi.getLastShower();
  if (response.data?.temDados) {
    // Converte para HistoryData
    const historyData = {
      startDate: response.data.startTime,
      endDate: response.data.endTime,
      qtdLiters: response.data.liters ?? 0,
      temperatures: response.data.temperatures ?? [],
    };
    await addShower(historyData);
    await showerApi.confirmLastShower();
    setHasPendingShower(false);
  }
};
```

### UI - Card de Banho Pendente
```tsx
{hasPendingShower && !externalShowerActive && (
  <View style={[styles.externalShowerCard, { backgroundColor: '#fff3e0' }]}>
    <Ionicons name="cloud-download" size={24} color="#FF9800" />
    <ThemedText>Banho Pendente</ThemedText>
    <TouchableOpacity onPress={handleSyncPendingShower}>
      <Text>Atualizar</Text>
    </TouchableOpacity>
  </View>
)}
```

---

## Arquivos do Projeto

| Arquivo | Descrição |
|---------|-----------|
| `app/services/showerApi.ts` | API client com `getLastShower()`, `confirmLastShower()` |
| `app/(tabs)/shower.tsx` | Tela de banho com detecção de pendentes |
| `hooks/useTimer.ts` | Hook de cronômetro (inclui `setSeconds`) |
| `docs/esp01_servidor_v2.ino` | **Código ESP-01 sem SPIFFS** |
| `docs/heltec_interface.ino` | Código Heltec V2 (teclado+display) |

---

## Hardware

- **ESP-01 (ESP8266)** - Servidor Web em 192.168.1.86
- **Arduino UNO** - Sensor DS18B20 (temperatura via Serial)
- **Heltec V2 (ESP32)** - Interface física (teclado 4x4 + OLED)

## Dependências Arduino

### ESP-01 (ESP8266) - esp01_servidor_v2.ino
```cpp
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <ArduinoJson.h>
#include <WiFiUdp.h>
#include <NTPClient.h>
// SEM SPIFFS!
```

### Arduino UNO
```cpp
#include <SoftwareSerial.h>
#include <OneWire.h>
#include <DallasTemperature.h>
```

---

## Diagrama de Estados (App)

```
┌─────────┐  hasPendingShower=true  ┌──────────────────┐
│  IDLE   │ ──────────────────────► │ Mostra Card      │
│         │                         │ "Banho Pendente" │
└────┬────┘                         └────────┬─────────┘
     │                                       │
     │ banhoAtivo=true                       │ Click "Atualizar"
     │ iniciadoPor="heltec"                  ▼
     ▼                               ┌──────────────────┐
┌──────────────────┐                 │ handleSyncPending│
│ Mostra Card      │                 │ - getLastShower  │
│ "Banho Andamento"│                 │ - addShower      │
└──────────────────┘                 │ - confirmLast    │
                                     └──────────────────┘
```

---

## Testes em Desenvolvimento

### Mock de Banho Pendente
```typescript
// Em showerApi.ts - para simular banho do hardware
await showerApi.mockSaveLastShower({
  startDate: new Date(Date.now() - 600000).toISOString(),
  endDate: new Date().toISOString(),
  avgTemp: 38,
  temperatures: [{ date: '...', temperature: 37 }]
});

// Depois, simular detecção
const status = await showerApi.getMockSessionStatus();
// status.temBanhoPendente será true
```

---

## Futuro: Sensor de Fluxo

Quando implementado, o sensor YF-S201 no Arduino UNO poderá:
- Iniciar/finalizar banho automaticamente ao detectar fluxo
- Calcular litros consumidos
- Enviar `FLUXO_INICIO` e `FLUXO_FIM` ao ESP-01
