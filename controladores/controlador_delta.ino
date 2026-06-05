#include <OneWire.h>
#include <DallasTemperature.h>
#include <AltSoftSerial.h>

AltSoftSerial espSerial;

int LAMP = 3;

int nct = 116;
volatile int ncp = nct;
volatile int c1 = 1;

#define ONE_WIRE_BUS 4
OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

float temperatureC = 0;
float tempRef = 35.0;

unsigned long lastRead = 0;
const unsigned long interval = 250;
bool lendoSensor = false;

#define PINO_FLUXO 7

int estadoAnterior = HIGH;
int pulsos = 0;

unsigned long tempoAnterior = 0;
unsigned long tempoSemFluxo = 0;

float litrosTotal = 0;
bool banhoIniciado = false;

unsigned long horaInicioBanho = 0;
unsigned long horaFimBanho = 0;

void imprimirTempo(unsigned long ms) {
  unsigned long s = ms / 1000;
  unsigned long h = s / 3600;
  unsigned long m = (s % 3600) / 60;
  s = s % 60;

  if (h < 10) Serial.print('0');
  Serial.print(h);
  Serial.print(':');
  if (m < 10) Serial.print('0');
  Serial.print(m);
  Serial.print(':');
  if (s < 10) Serial.print('0');
  Serial.print(s);
}

void setup() {
  pinMode(LAMP, OUTPUT);
  pinMode(PINO_FLUXO, INPUT_PULLUP);

  Serial.begin(9600);
  espSerial.begin(9600);

  sensors.begin();
  sensors.setWaitForConversion(false);

  int numSensores = sensors.getDeviceCount();
  Serial.print(F("Sensores encontrados: "));
  Serial.println(numSensores);

  if (numSensores == 0) {
    Serial.println(F("ERRO: Sensor nao encontrado!"));
    while (1);
  }

  Serial.print(F("Temperatura alvo: "));
  Serial.print(tempRef);
  Serial.println(F(" C\n"));

  attachInterrupt(0, zero_crosss_int, RISING);
}

void loop() {
  unsigned long now = millis();

  int estadoAtual = digitalRead(PINO_FLUXO);
  if (estadoAnterior == HIGH && estadoAtual == LOW) {
    pulsos++;
  }
  estadoAnterior = estadoAtual;

  if (now - tempoAnterior >= 1000) {
    tempoAnterior = now;

    float vazao = pulsos / 7.5;
    litrosTotal += vazao / 60.0;

    Serial.print("Vazao: ");
    Serial.print(vazao);
    Serial.print(" | Total: ");
    Serial.println(litrosTotal);

    if (!banhoIniciado && litrosTotal > 0.2) {
      banhoIniciado = true;
      horaInicioBanho = now;
      tempoSemFluxo = 0;

      Serial.println(F(">>> BANHO INICIADO <<<"));
      espSerial.println("BANHO_INICIAR");
    }

    if (banhoIniciado) {
      if (vazao < 0.1) {
        if (tempoSemFluxo == 0) tempoSemFluxo = now;

        if (now - tempoSemFluxo > 5000) {
          horaFimBanho = now;

          Serial.println(F(">>> BANHO FINALIZADO <<<"));

          Serial.print(F("Hora inicio: "));
          imprimirTempo(horaInicioBanho);
          Serial.println();

          Serial.print(F("Hora fim:    "));
          imprimirTempo(horaFimBanho);
          Serial.println();

          Serial.print(F("Duracao:     "));
          imprimirTempo(horaFimBanho - horaInicioBanho);
          Serial.println();

          Serial.print(F("Total litros: "));
          Serial.print(litrosTotal);
          Serial.println(F(" L"));

          espSerial.println("BANHO_PARAR");

          banhoIniciado = false;
          litrosTotal = 0;
          tempoSemFluxo = 0;
        }
      } else {
        tempoSemFluxo = 0;
      }
    }

    pulsos = 0;
  }

  if (now - lastRead >= interval) {
    lastRead = now;

    if (!lendoSensor) {
      sensors.requestTemperatures();
      lendoSensor = true;
    } else {
      temperatureC = sensors.getTempCByIndex(0);
      lendoSensor = false;

      Serial.println(F("------------- STATUS -------------"));

      Serial.print(F("Tempo ligado:    "));
      imprimirTempo(now);
      Serial.println();

      Serial.print(F("Temp atual:      "));
      Serial.print(temperatureC);
      Serial.println(F(" C"));

      Serial.print(F("Temp alvo:       "));
      Serial.print(tempRef);
      Serial.println(F(" C"));

      Serial.print(F("Potencia (ncp):  "));
      Serial.print(ncp);
      Serial.print(F(" / "));
      Serial.println(nct);

      Serial.print(F("Banho ativo:     "));
      Serial.println(banhoIniciado ? F("SIM") : F("NAO"));

      if (banhoIniciado) {
        Serial.print(F("Inicio banho:    "));
        imprimirTempo(horaInicioBanho);
        Serial.println();

        Serial.print(F("Litros parciais: "));
        Serial.print(litrosTotal);
        Serial.println(F(" L"));
      }

      if (temperatureC != DEVICE_DISCONNECTED_C && temperatureC != 85.0) {

        espSerial.print("TEMP:");
        espSerial.println(temperatureC);

        // Controle por grau: para cada 1 grau de diferença, altera 5 unidades
        float delta = temperatureC - tempRef; // positivo: acima do alvo

        if (delta >= 1.0) {
          int deg = (int)delta; // graus inteiros acima
          int change = 5 * deg;
          if (ncp > 0) {
            ncp -= change;
            if (ncp < 0) ncp = 0;
            Serial.print(F("Diminuindo potencia (-"));
            Serial.print(change);
            Serial.println(F(")"));
          }
        } else if (delta <= -1.0) {
          int deg = (int)(-delta); // graus inteiros abaixo
          int change = 5 * deg;
          if (ncp < nct) {
            ncp += change;
            if (ncp > nct) ncp = nct;
            Serial.print(F("Aumentando potencia (+"));
            Serial.print(change);
            Serial.println(F(")"));
          }
        } else {
          Serial.println(F("Temperatura ideal"));
        }

      } else {
        Serial.println(F("ERRO: leitura do sensor falhou!"));
      }

      Serial.println(F("----------------------------------\n"));
    }
  }
}

void zero_crosss_int() {
  if (c1 >= nct) c1 = 0;

  if (c1 < ncp) {
    delayMicroseconds(390);
    digitalWrite(LAMP, HIGH);
    delayMicroseconds(50);
    digitalWrite(LAMP, LOW);
  }
  c1++;
}
