#include <Keypad.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Wire.h>
#include <WiFi.h>
#include <HTTPClient.h>

const char* ssid = "ssdi";
const char* password = "passoword";

const char* ESP01_IP = "10.130.158.232";

#define OLED_SDA 4
#define OLED_SCL 15
#define OLED_RST 16
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RST);

const byte ROWS = 4;
const byte COLS = 4;
byte rowPins[ROWS] = {13, 2, 23, 18};
byte colPins[COLS] = {32, 5, 21, 14};

char keys[ROWS][COLS] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};

Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);

String inputTemp = "";
bool banhoAtivo = false;
float tempAtual = 0;
float tempAlvo = 38;

unsigned long tempoServidorSeg = 0;
unsigned long tsUltimoSync = 0;
unsigned long intervaloPolling = 3000;
unsigned long ultimaAtualizacao = 0;
unsigned long ultimoTickDisplay = 0;

bool timerAtivo = false;
unsigned long timerDuracaoSeg = 0;
unsigned long timerInicioMillis = 0;

bool primeiroSyncFeito = false;

void desenharInterface(String valor, int tamanhoFonte);
void desenharTelaPrincipal();
void enviarTemperatura(String valor);
void atualizarStatus();
unsigned long calcularTempoAtual();
unsigned long calcularTimerRestante();
String formatarTempo(unsigned long segundos);
void setarTimer(String minutos);
void verificarTimer();
float parseJsonFloat(const String& json, const String& chave);
long parseJsonLong(const String& json, const String& chave);
bool parseJsonBool(const String& json, const String& chave);

void setup() {
  Serial.begin(115200);

  pinMode(OLED_RST, OUTPUT);
  digitalWrite(OLED_RST, LOW);
  delay(20);
  digitalWrite(OLED_RST, HIGH);
  Wire.begin(OLED_SDA, OLED_SCL);

  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("Erro OLED");
    for (;;);
  }
  display.setTextColor(WHITE);
  display.clearDisplay();

  desenharInterface("Reset WiFi", 1);
  WiFi.disconnect(true);
  delay(1000);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);

  desenharInterface("Conectando...", 1);
  WiFi.begin(ssid, password);

  int tentativas = 0;
  while (WiFi.status() != WL_CONNECTED && tentativas < 40) {
    delay(500);
    Serial.print(".");
    tentativas++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    desenharInterface("WiFi OK!", 1);
    Serial.println("\nIP: " + WiFi.localIP().toString());
  } else {
    desenharInterface("Erro WiFi", 1);
  }

  delay(1500);

  atualizarStatus();
  desenharTelaPrincipal();
}

void loop() {
  char key = keypad.getKey();

  if (key) {
    switch (key) {
      case '0': case '1': case '2': case '3': case '4':
      case '5': case '6': case '7': case '8': case '9':
        if (inputTemp.length() < 2) {
          inputTemp += key;
          if (banhoAtivo && !timerAtivo) {
            desenharInterface(inputTemp + " min", 2);
          } else {
            desenharInterface(inputTemp + "_", 2);
          }
        }
        break;

      case 'A':
        if (inputTemp.length() > 0) {
          if (banhoAtivo && !timerAtivo) {
            setarTimer(inputTemp);
          } else {
            enviarTemperatura(inputTemp);
          }
          inputTemp = "";
        }
        break;

      case 'C':
      case '*':
        inputTemp = "";
        desenharTelaPrincipal();
        break;

      default:
        break;
    }
  }
  if (millis() - ultimaAtualizacao > intervaloPolling) {
    atualizarStatus();
    ultimaAtualizacao = millis();
  }

  if (banhoAtivo && timerAtivo) {
    verificarTimer();
  }

  if (banhoAtivo && millis() - ultimoTickDisplay > 1000) {
    desenharTelaPrincipal();
    ultimoTickDisplay = millis();
  }
}

void onBanhoIniciado() {
  banhoAtivo = true;
  timerAtivo = false;
  desligarLed();
  Serial.println("Sensor de fluxo: banho iniciado");

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("** FLUXO DETECTADO **");
  display.drawLine(0, 11, 128, 11, WHITE);
  display.setCursor(0, 20);
  display.println("Banho iniciado!");
  display.setCursor(0, 35);
  display.println("Digite min + A: timer");
  display.setCursor(0, 50);
  display.print("Temp alvo: ");
  display.print((int)tempAlvo);
  display.println(" C");
  display.display();
  delay(2000);
}

void onBanhoFinalizado() {
  unsigned long tempoFinal = calcularTempoAtual();
  banhoAtivo = false;
  timerAtivo = false;
  tempoServidorSeg = 0;

  Serial.println("Sensor de fluxo: banho finalizado");

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("* BANHO FINALIZADO *");
  display.drawLine(0, 11, 128, 11, WHITE);
  display.setCursor(0, 20);
  display.print("Duracao: ");
  display.println(formatarTempo(tempoFinal));
  display.setCursor(0, 35);
  display.println("Chuveiro fechado!");
  display.setCursor(0, 50);
  display.display();
}

void setarTimer(String minutos) {
  int min = minutos.toInt();
  if (min <= 0 || min > 60) {
    desenharInterface("1-60 min!", 1);
    delay(1500);
    desenharTelaPrincipal();
    return;
  }

  timerDuracaoSeg = (unsigned long)min * 60;
  timerInicioMillis = millis();
  timerAtivo = true;

  Serial.println("Timer setado: " + String(min) + " min");

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("TIMER DEFINIDO");
  display.drawLine(0, 11, 128, 11, WHITE);
  display.setTextSize(3);
  display.setCursor(20, 28);
  display.print(min);
  display.print(" min");
  display.display();
  delay(2000);

  desenharTelaPrincipal();
}

void verificarTimer() {
  unsigned long restante = calcularTimerRestante();

  if (restante == 0) {
    timerAtivo = false;
    display.clearDisplay();
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.println("!! TEMPO ESGOTADO !!");
    display.drawLine(0, 11, 128, 11, WHITE);
    display.setTextSize(2);
    display.setCursor(10, 25);
    display.println("SAIR DO");
    display.setCursor(10, 45);
    display.println("BANHO!");
    display.display();
  }
}

unsigned long calcularTimerRestante() {
  if (!timerAtivo) return 0;
  unsigned long elapsed = (millis() - timerInicioMillis) / 1000;
  if (elapsed >= timerDuracaoSeg) return 0;
  return timerDuracaoSeg - elapsed;
}

unsigned long calcularTempoAtual() {
  if (!banhoAtivo) return 0;
  unsigned long elapsed = (millis() - tsUltimoSync) / 1000;
  return tempoServidorSeg + elapsed;
}

String formatarTempo(unsigned long segundos) {
  int h = segundos / 3600;
  int m = (segundos % 3600) / 60;
  int s = segundos % 60;

  char buf[12];
  if (h > 0) {
    snprintf(buf, sizeof(buf), "%d:%02d:%02d", h, m, s);
  } else {
    snprintf(buf, sizeof(buf), "%02d:%02d", m, s);
  }
  return String(buf);
}

float parseJsonFloat(const String& json, const String& chave) {
  String busca = "\"" + chave + "\":";
  int idx = json.indexOf(busca);
  if (idx < 0) return -1;
  String val = json.substring(idx + busca.length());
  val.trim();
  return val.toFloat();
}

long parseJsonLong(const String& json, const String& chave) {
  String busca = "\"" + chave + "\":";
  int idx = json.indexOf(busca);
  if (idx < 0) return -1;
  String val = json.substring(idx + busca.length());
  val.trim();
  return val.toInt();
}

bool parseJsonBool(const String& json, const String& chave) {
  String busca = "\"" + chave + "\":";
  int idx = json.indexOf(busca);
  if (idx < 0) return false;
  String val = json.substring(idx + busca.length());
  val.trim();
  return val.startsWith("true");
}

void enviarTemperatura(String valor) {
  if (WiFi.status() != WL_CONNECTED) {
    desenharInterface("Sem WiFi!", 1);
    delay(1500);
    desenharTelaPrincipal();
    return;
  }

  WiFiClient client;
  HTTPClient http;

  valor.trim();
  String url = "http://" + String(ESP01_IP) + "/temperatura/" + valor;

  desenharInterface("Enviando...", 1);

  http.setTimeout(5000);
  if (http.begin(client, url)) {
    http.addHeader("Connection", "close");
    int httpCode = http.GET();

    if (httpCode == 200) {
      tempAlvo = valor.toFloat();
      Serial.println("Temperatura definida: " + valor);

      display.clearDisplay();
      display.setTextSize(1);
      display.setCursor(0, 0);
      display.println("TEMPERATURA DEFINIDA");
      display.drawLine(0, 11, 128, 11, WHITE);
      display.setTextSize(3);
      display.setCursor(20, 28);
      display.print(valor);
      display.print(" C");
      display.display();
      delay(2000);
    } else {
      desenharInterface("Erro!", 1);
      delay(1500);
    }
    http.end();
  }

  desenharTelaPrincipal();
}

void atualizarStatus() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClient client;
  HTTPClient http;

  String url = "http://" + String(ESP01_IP) + "/banho/status";

  http.setTimeout(3000);
  if (http.begin(client, url)) {
    http.addHeader("Connection", "close");
    int httpCode = http.GET();

    if (httpCode == 200) {
      String payload = http.getString();
      Serial.println("Status: " + payload);

      bool servidorBanhoAtivo = parseJsonBool(payload, "banhoAtivo");
      long tempoDecorrido = parseJsonLong(payload, "tempoDecorrido");
      float tempAtualServidor = parseJsonFloat(payload, "temperaturaAtual");
      float tempAlvoServidor = parseJsonFloat(payload, "temperaturaAlvo");

      if (tempAtualServidor >= 0) tempAtual = tempAtualServidor;
      if (tempAlvoServidor >= 0) tempAlvo = tempAlvoServidor;

      if (!primeiroSyncFeito) {
        banhoAtivo = servidorBanhoAtivo;
        primeiroSyncFeito = true;
        Serial.println("Primeiro sync — estado: " + String(banhoAtivo ? "banho ativo" : "sem banho"));
      } else if (servidorBanhoAtivo && !banhoAtivo) {
        onBanhoIniciado();
      } else if (!servidorBanhoAtivo && banhoAtivo) {
        onBanhoFinalizado();
      }

      if (banhoAtivo && tempoDecorrido >= 0) {
        tempoServidorSeg = (unsigned long)tempoDecorrido;
        tsUltimoSync = millis();
      }
    }
    http.end();
  }
}

void desenharInterface(String valor, int tamanhoFonte) {
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("SISTEMA DE CONTROLE");
  display.drawLine(0, 11, 128, 11, WHITE);

  display.setTextSize(tamanhoFonte);
  display.setCursor(5, 30);
  display.print(valor);

  if (tamanhoFonte == 2 && inputTemp != "") {
    display.print(" C");
  }
  display.display();
}

void desenharTelaPrincipal() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);

  if (banhoAtivo) {
    unsigned long tempo = calcularTempoAtual();
    display.print("BANHO ");
    display.println(formatarTempo(tempo));
  } else {
    display.println("SISTEMA DE CONTROLE");
  }
  display.drawLine(0, 11, 128, 11, WHITE);

  display.setCursor(0, 16);
  display.print("Atual: ");
  display.print(tempAtual, 1);
  display.println(" C");

  display.setCursor(0, 28);
  display.print("Alvo:  ");
  display.print(tempAlvo, 1);
  display.println(" C");

  if (banhoAtivo && timerAtivo) {
    unsigned long restante = calcularTimerRestante();
    display.setCursor(74, 16);
    display.print("T:");
    display.print(formatarTempo(restante));
  }

  display.drawLine(0, 40, 128, 40, WHITE);

  display.setCursor(0, 45);
  if (banhoAtivo) {
    if (timerAtivo) {
      display.println("Timer ativo");
    } else {
      display.println("0-9+A: Setar timer");
    }
  } else {
    display.println("0-9+A: Setar temp");
  }

  display.setCursor(0, 55);
  if (banhoAtivo) {
    display.println("C:Limpar  Auto:fluxo");
  } else {
    display.println("C:Limpar  Aguardando");
  }

  display.display();
}