# Guia de Integração com Hardware (ESP32/Arduino)

Este documento explica como integrar o aplicativo de chuveiro inteligente com o hardware (ESP32 ou Arduino).

## Arquitetura da Comunicação

O aplicativo se comunica com **dois ESP32** via HTTP REST API na mesma rede Wi-Fi.

```
┌─────────────┐                 ┌──────────────────────┐
│   App       │    HTTP/REST    │  ESP32 Temperatura   │
│  (React     │ ◄─────────────► │  (192.168.1.86)      │
│   Native)   │                 │  - Sensor de temp    │
└─────────────┘                 └──────────────────────┘
       │
       │        HTTP/REST       ┌──────────────────────┐
       └──────────────────────► │  ESP32 Fluxo         │
                                │  (192.168.1.87)      │
                                │  - Sensor de fluxo   │
                                │  - Medidor de litros │
                                └──────────────────────┘
```

## Endpoints Configurados

### ESP32 Temperatura (192.168.1.86)

#### GET `/temperatura/atual`
Retorna a temperatura atual do sensor.

**Response:**
```json
{
  "temperature": 38.5
}
```

#### GET `/temperatura/{valor}`
Define a temperatura desejada.

**Exemplo:** `http://192.168.1.86/temperatura/40`

**Response:** OK ou status HTTP 200

---

### ESP32 Sensor de Fluxo (192.168.1.87)

#### GET `/`
Retorna o status do fluxo de água e consumo.

**Response:**
```json
{
  "flowDetected": true,
  "liters": 45.5
}
```

#### GET `/reset` (opcional)
Reseta o contador de litros.

**Response:**
```json
{
  "success": true
}
```

## Configuração no App

Os IPs estão configurados em `app/services/showerApi.ts`:

```typescript
const TEMPERATURE_DEVICE_IP = '192.168.1.86';
const FLOW_DEVICE_IP = '192.168.1.87';
```

Para usar hardware real, certifique-se de que:
```typescript
const USE_MOCK = false;
```

## Exemplo de Código - ESP32 Temperatura (192.168.1.86)

```cpp
#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>

const char* ssid = "SUA_REDE_WIFI";
const char* password = "SUA_SENHA";

WebServer server(80);

float currentTemperature = 25.0;
float targetTemperature = 38.0;

// Sensor de temperatura (ex: DS18B20)
// Adicione suas bibliotecas aqui

void setup() {
  Serial.begin(115200);
  
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(1000);
    Serial.println("Conectando ao WiFi...");
  }
  Serial.println("Conectado! IP: " + WiFi.localIP().toString());
  
  // Rotas HTTP
  server.on("/temperatura/atual", HTTP_GET, handleGetTemperature);
  // Rota com parâmetro para definir temperatura
  server.onNotFound(handleSetTemperature);
  
  server.enableCORS(true);
  server.begin();
}

void loop() {
  server.handleClient();
  // Atualiza temperatura do sensor
  // currentTemperature = readTemperatureSensor();
}

void handleGetTemperature() {
  StaticJsonDocument<100> doc;
  doc["temperature"] = currentTemperature;
  
  String response;
  serializeJson(doc, response);
  server.send(200, "application/json", response);
}

void handleSetTemperature() {
  String uri = server.uri();
  // Espera formato: /temperatura/{valor}
  if (uri.startsWith("/temperatura/") && uri != "/temperatura/atual") {
    String tempStr = uri.substring(13); // Remove "/temperatura/"
    targetTemperature = tempStr.toFloat();
    Serial.println("Nova temperatura: " + String(targetTemperature));
    // Aqui você controla o aquecedor
    server.send(200, "text/plain", "OK");
  } else {
    server.send(404, "text/plain", "Not found");
  }
}
```

## Exemplo de Código - ESP32 Sensor de Fluxo (192.168.1.87)

```cpp
#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>

const char* ssid = "SUA_REDE_WIFI";
const char* password = "SUA_SENHA";

WebServer server(80);

// Sensor de fluxo
const int flowSensorPin = 2;
volatile int flowPulseCount = 0;
float litersConsumed = 0.0;
bool flowDetected = false;
unsigned long lastFlowTime = 0;

void IRAM_ATTR flowPulseCounter() {
  flowPulseCount++;
}

void setup() {
  Serial.begin(115200);
  
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(1000);
    Serial.println("Conectando ao WiFi...");
  }
  Serial.println("Conectado! IP: " + WiFi.localIP().toString());
  
  pinMode(flowSensorPin, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(flowSensorPin), flowPulseCounter, FALLING);
  
  server.on("/", HTTP_GET, handleStatus);
  server.on("/reset", HTTP_GET, handleReset);
  
  server.enableCORS(true);
  server.begin();
}

void loop() {
  server.handleClient();
  
  // Atualiza leitura a cada segundo
  if (millis() - lastFlowTime > 1000) {
    float flowRate = (flowPulseCount / 7.5); // Ajuste conforme seu sensor
    litersConsumed += flowRate / 60.0;
    flowDetected = flowPulseCount > 0;
    flowPulseCount = 0;
    lastFlowTime = millis();
  }
}

void handleStatus() {
  StaticJsonDocument<100> doc;
  doc["flowDetected"] = flowDetected;
  doc["liters"] = litersConsumed;
  
  String response;
  serializeJson(doc, response);
  server.send(200, "application/json", response);
}

void handleReset() {
  litersConsumed = 0.0;
  server.send(200, "application/json", "{\"success\":true}");
}
```

## Modo de Desenvolvimento/Simulação

O app inclui um modo de simulação para desenvolvimento sem hardware. Para usar:

1. Em `app/services/showerApi.ts` defina `USE_MOCK = true`
2. Use os botões "[DEV]" na interface para simular início/fim do banho

## Hardware Necessário

- **2x ESP32** (um para temperatura, outro para fluxo)
- **Sensor de temperatura** (ex: DS18B20, PT100)
- **Sensor de fluxo de água** (ex: YF-S201)
- **Relé** para controle do chuveiro (opcional)

## Dicas

1. **CORS**: Certifique-se de que o ESP32 aceita requisições de qualquer origem com `server.enableCORS(true)`

2. **IP Fixo**: Configure IP fixo no ESP32 ou use mDNS:
   ```cpp
   WiFi.config(IPAddress(192,168,1,86), gateway, subnet);
   ```

3. **Timeout**: O app tem timeout de 5 segundos para requisições
