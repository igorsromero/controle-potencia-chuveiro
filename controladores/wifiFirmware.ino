#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>

const char* ssid = "ZFlip6";
const char* password = "igorlindo123";

ESP8266WebServer server(80);

// ----------------------
// ESTADO
// ----------------------
bool banhoAtivo = false;
bool temBanhoPendente = false;

unsigned long inicioMillis = 0;
unsigned long fimMillis = 0;

float temperaturaAlvo = 31.0;
float temperaturaAtual = 0.0;

String iniciadoPor = "";

// histórico
bool temDados = false;
float litrosUltimo = 0;
float mediaTemp = 0;

// serial
String comandoSerial = "";

// ----------------------
// DEBUG
// ----------------------
#define DEBUG 1
void log(String msg) {
  if (DEBUG) Serial.println(msg);
}

// ----------------------
// HELPERS
// ----------------------
String getISOTime() {
  return "2026-04-29T08:00:00.000Z";
}

String getDateTime() {
  return "2026-04-29 08:00:00";
}

// ----------------------
// AÇÕES
// ----------------------
void iniciarBanho(String origem, float temp) {
  log("🚿 BANHO INICIADO");

  banhoAtivo = true;
  inicioMillis = millis();
  iniciadoPor = origem;
  temperaturaAlvo = temp;
}

void pararBanho() {
  log("🚫 BANHO FINALIZADO");

  banhoAtivo = false;
  fimMillis = millis();

  mediaTemp = temperaturaAtual;
  temDados = true;
}

// ----------------------
// ROTAS
// ----------------------
void handleTemperatura() {
  String uri = server.uri();
  float valor = uri.substring(uri.lastIndexOf("/") + 1).toFloat();

  temperaturaAlvo = valor;

  log("🌐 /temperatura -> " + String(valor));

  server.send(200, "text/plain", "OK");
}

// ----------------------
void handleIniciar() {
  float temp = server.hasArg("temp") ? server.arg("temp").toFloat() : temperaturaAlvo;
  String by = server.hasArg("by") ? server.arg("by") : "desconhecido";

  log("🌐 /banho/iniciar temp=" + String(temp) + " by=" + by);

  iniciarBanho(by, temp);

  server.send(200, "text/plain", "OK");
}

// ----------------------
void handleParar() {
  log("🌐 /banho/parar");

  pararBanho();

  String json = "{ \"litros\": " + String(litrosUltimo, 1) + " }";

  log("📤 litros=" + String(litrosUltimo));

  server.send(200, "application/json", json);
}

// ----------------------
void handleStatus() {
  unsigned long tempo = banhoAtivo ? (millis() - inicioMillis) / 1000 : 0;

  log("🌐 /banho/status");

  String json = "{";
  json += "\"banhoAtivo\":" + String(banhoAtivo ? "true" : "false") + ",";
  json += "\"tempoDecorrido\":" + String(tempo) + ",";
  json += "\"temperaturaAlvo\":" + String(temperaturaAlvo, 1) + ",";
  json += "\"temperaturaAtual\":" + String(temperaturaAtual, 1) + ",";
  json += "\"iniciadoPor\":\"" + iniciadoPor + "\",";
  json += "\"inicioISO\":\"" + getISOTime() + "\",";
  json += "\"temBanhoPendente\":" + String(temBanhoPendente ? "true" : "false");
  json += "}";

  server.send(200, "application/json", json);
}

// ----------------------
void handleUltimo() {
  log("🌐 /banho/ultimo");

  if (!temDados) {
    server.send(200, "application/json", "{ \"temDados\": false }");
    return;
  }

  String json = "{";
  json += "\"temDados\": true,";
  json += "\"startTime\":\"" + getDateTime() + "\",";
  json += "\"endTime\":\"" + getDateTime() + "\",";
  json += "\"avgTemperature\":" + String(mediaTemp, 1) + ",";
  json += "\"liters\":" + String(litrosUltimo, 1) + ",";
  json += "\"temperatures\":[";
  json += "{ \"date\":\"" + getDateTime() + "\", \"temperature\":" + String(temperaturaAtual, 1) + "}";
  json += "]";
  json += "}";

  server.send(200, "application/json", json);
}

// ----------------------
void setup() {
  Serial.begin(9600);

  log("🚀 ESP INICIANDO...");

  WiFi.begin(ssid, password);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  log("\n✅ WiFi conectado");
  log("IP: " + WiFi.localIP().toString());

  server.on("/banho/iniciar", handleIniciar);
  server.on("/banho/parar", handleParar);
  server.on("/banho/status", handleStatus);
  server.on("/banho/ultimo", handleUltimo);

  server.onNotFound([]() {
    if (server.uri().startsWith("/temperatura/")) {
      handleTemperatura();
    } else {
      log("❌ Rota não encontrada: " + server.uri());
      server.send(404, "text/plain", "Not found");
    }
  });

  server.begin();
  log("🌐 Servidor HTTP iniciado");
}

// ----------------------
void loop() {

  server.handleClient();

  if (Serial.available()) {
    char c = Serial.read();

    if (c == '\n') {
      comandoSerial.trim();
      log("📥 SERIAL: " + comandoSerial);

      processarComando(comandoSerial);
      comandoSerial = "";
    } else {
      comandoSerial += c;

      if (comandoSerial.length() > 100) {
        comandoSerial = "";
      }
    }
  }
}

// ----------------------
void processarComando(String cmd) {

  if (cmd == "BANHO_INICIAR") {
    iniciarBanho("arduino", temperaturaAlvo);
  }

  else if (cmd == "BANHO_PARAR") {
    pararBanho();
  }

  else if (cmd.startsWith("TEMP:")) {
    temperaturaAtual = cmd.substring(5).toFloat();
    log("🌡 TEMP: " + String(temperaturaAtual));
  }

  else if (cmd.startsWith("LITROS:")) {
    litrosUltimo = cmd.substring(7).toFloat();
    log("💧 LITROS: " + String(litrosUltimo));
  }

  else {
    log("⚠️ Comando desconhecido: " + cmd);
  }
}