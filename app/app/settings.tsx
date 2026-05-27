import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { useSettings } from '@/app/context/SettingsContext';

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const router = useRouter();
  const { settings, updateGoals, updateTariffs, resetSettings } = useSettings();

  // Estados locais para edição
  const [timeLimit, setTimeLimit] = useState(String(Math.floor(settings.goals.timeLimit / 60)));
  const [litersLimit, setLitersLimit] = useState(String(settings.goals.litersLimit));
  const [alertEnabled, setAlertEnabled] = useState(settings.goals.alertEnabled);
  const [vibrationEnabled, setVibrationEnabled] = useState(settings.goals.vibrationEnabled);
  
  const [waterPrice, setWaterPrice] = useState(String(settings.tariffs.waterPricePerM3));
  const [energyPrice, setEnergyPrice] = useState(String(settings.tariffs.energyPricePerKwh));
  const [showerPower, setShowerPower] = useState(String(settings.tariffs.showerPowerKw));

  const handleSaveGoals = async () => {
    const timeLimitSeconds = Math.max(0, parseInt(timeLimit) || 0) * 60;
    const liters = Math.max(0, parseInt(litersLimit) || 0);
    
    await updateGoals({
      timeLimit: timeLimitSeconds,
      litersLimit: liters,
      alertEnabled,
      vibrationEnabled,
    });
    
    Alert.alert('Sucesso', 'Metas salvas com sucesso!');
  };

  const handleSaveTariffs = async () => {
    const water = Math.max(0, parseFloat(waterPrice.replace(',', '.')) || 0);
    const energy = Math.max(0, parseFloat(energyPrice.replace(',', '.')) || 0);
    const power = Math.max(0, parseFloat(showerPower.replace(',', '.')) || 0);
    
    await updateTariffs({
      waterPricePerM3: water,
      energyPricePerKwh: energy,
      showerPowerKw: power,
    });
    
    Alert.alert('Sucesso', 'Tarifas salvas com sucesso!');
  };

  const handleReset = () => {
    Alert.alert(
      'Restaurar Padrões',
      'Deseja restaurar todas as configurações para os valores padrão?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: async () => {
            await resetSettings();
            // Atualiza estados locais
            setTimeLimit('5');
            setLitersLimit('50');
            setAlertEnabled(true);
            setVibrationEnabled(true);
            setWaterPrice('12.50');
            setEnergyPrice('0.75');
            setShowerPower('5.5');
            Alert.alert('Sucesso', 'Configurações restauradas!');
          },
        },
      ]
    );
  };

  const cardBg = colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5';
  const inputBg = colorScheme === 'dark' ? '#1a1a1a' : '#ffffff';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <ThemedText type="title" color={colors.text}>Configurações</ThemedText>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Seção: Metas de Banho */}
        <View style={[styles.section, { backgroundColor: cardBg }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="flag" size={24} color={colors.tint} />
            <ThemedText type="subtitle" color={colors.text} style={styles.sectionTitle}>
              Metas de Banho
            </ThemedText>
          </View>

          <View style={styles.inputGroup}>
            <ThemedText color={colors.text} style={styles.label}>
              Limite de tempo (minutos)
            </ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, color: colors.text, borderColor: colors.icon }]}
              value={timeLimit}
              onChangeText={setTimeLimit}
              keyboardType="numeric"
              placeholder="0 = sem limite"
              placeholderTextColor={colors.icon}
            />
            <Text style={[styles.hint, { color: colors.icon }]}>
              Defina 0 para desativar o alerta de tempo
            </Text>
          </View>

          <View style={styles.inputGroup}>
            <ThemedText color={colors.text} style={styles.label}>
              Limite de litros
            </ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, color: colors.text, borderColor: colors.icon }]}
              value={litersLimit}
              onChangeText={setLitersLimit}
              keyboardType="numeric"
              placeholder="0 = sem limite"
              placeholderTextColor={colors.icon}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchInfo}>
              <Ionicons name="notifications" size={20} color={colors.icon} />
              <ThemedText color={colors.text} style={styles.switchLabel}>
                Alerta sonoro
              </ThemedText>
            </View>
            <Switch
              value={alertEnabled}
              onValueChange={setAlertEnabled}
              trackColor={{ false: colors.icon, true: colors.tint }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchInfo}>
              <Ionicons name="phone-portrait" size={20} color={colors.icon} />
              <ThemedText color={colors.text} style={styles.switchLabel}>
                Vibração
              </ThemedText>
            </View>
            <Switch
              value={vibrationEnabled}
              onValueChange={setVibrationEnabled}
              trackColor={{ false: colors.icon, true: colors.tint }}
            />
          </View>

          <TouchableOpacity
            style={[styles.saveButton, { backgroundColor: colors.tint }]}
            onPress={handleSaveGoals}
          >
            <Text style={styles.saveButtonText}>Salvar Metas</Text>
          </TouchableOpacity>
        </View>

        {/* Seção: Tarifas */}
        <View style={[styles.section, { backgroundColor: cardBg }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="cash" size={24} color="#27ae60" />
            <ThemedText type="subtitle" color={colors.text} style={styles.sectionTitle}>
              Tarifas (Estimativa de Conta)
            </ThemedText>
          </View>

          <View style={styles.inputGroup}>
            <ThemedText color={colors.text} style={styles.label}>
              Preço da água (R$ por m³)
            </ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, color: colors.text, borderColor: colors.icon }]}
              value={waterPrice}
              onChangeText={setWaterPrice}
              keyboardType="decimal-pad"
              placeholder="12.50"
              placeholderTextColor={colors.icon}
            />
            <Text style={[styles.hint, { color: colors.icon }]}>
              Consulte sua conta de água para o valor exato
            </Text>
          </View>

          <View style={styles.inputGroup}>
            <ThemedText color={colors.text} style={styles.label}>
              Preço da energia (R$ por kWh)
            </ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, color: colors.text, borderColor: colors.icon }]}
              value={energyPrice}
              onChangeText={setEnergyPrice}
              keyboardType="decimal-pad"
              placeholder="0.75"
              placeholderTextColor={colors.icon}
            />
          </View>

          <View style={styles.inputGroup}>
            <ThemedText color={colors.text} style={styles.label}>
              Potência do chuveiro (kW)
            </ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, color: colors.text, borderColor: colors.icon }]}
              value={showerPower}
              onChangeText={setShowerPower}
              keyboardType="decimal-pad"
              placeholder="5.5"
              placeholderTextColor={colors.icon}
            />
            <Text style={[styles.hint, { color: colors.icon }]}>
              Geralmente entre 3.5kW (morno) e 7.5kW (quente)
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.saveButton, { backgroundColor: '#27ae60' }]}
            onPress={handleSaveTariffs}
          >
            <Text style={styles.saveButtonText}>Salvar Tarifas</Text>
          </TouchableOpacity>
        </View>

        {/* Botão de Reset */}
        <TouchableOpacity
          style={[styles.resetButton, { borderColor: '#e74c3c' }]}
          onPress={handleReset}
        >
          <Ionicons name="refresh" size={20} color="#e74c3c" />
          <Text style={styles.resetButtonText}>Restaurar Configurações Padrão</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  section: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  sectionTitle: {
    marginLeft: 12,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    marginBottom: 8,
    fontWeight: '500',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  hint: {
    fontSize: 12,
    marginTop: 4,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(128, 128, 128, 0.2)',
  },
  switchInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  switchLabel: {
    fontSize: 16,
  },
  saveButton: {
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 2,
    gap: 8,
  },
  resetButtonText: {
    color: '#e74c3c',
    fontSize: 16,
    fontWeight: '500',
  },
});
