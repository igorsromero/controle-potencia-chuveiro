import { useLocalSearchParams } from 'expo-router';
import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { PageContainer } from '@/layouts/styles';
import { SafeAreaView, useColorScheme, ScrollView, Text, ActivityIndicator, View } from 'react-native';
import { useHistory } from '@/app/context/DataContext';
import { getTimeIntervalInMinutes } from '@/app/utils/getTimeInterval';
import { getAverageTemperature } from '@/app/utils/getAverageTemperature';
import { formatDate } from '@/app/utils/formatDate';
import { LineChartComponent } from '@/components/Charts/LineChart';

export default function HistoryDetails() {
  const colorScheme = useColorScheme();
  const { id } = useLocalSearchParams();
  const { history, isLoading } = useHistory();

  if (isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={Colors[colorScheme ?? 'light'].tint} />
      </SafeAreaView>
    );
  }

  const data = history.find(item => item.id.toString() === id);

  if (!data) {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: Colors[colorScheme ?? 'light'].text }}>
          Histórico não encontrado.
        </Text>
      </SafeAreaView>
    );
  }

  // Extrair dados para o gráfico de temperatura
  const temperatureData = data.temperatures.map(t => t.temperature);
  const temperatureLabels = data.temperatures.map(t => {
    const time = new Date(t.date);
    return `${time.getHours()}:${time.getMinutes().toString().padStart(2, '0')}`;
  });

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <PageContainer>
          <ThemedText type='title' color={Colors[colorScheme ?? 'light'].text}>
            Detalhes de {formatDate(data.startDate)}
          </ThemedText>
          <Text style={{ color: Colors[colorScheme ?? 'light'].text }}>
            Duração: {getTimeIntervalInMinutes(data.startDate, data.endDate)} minutos
          </Text>
          <Text style={{ color: Colors[colorScheme ?? 'light'].text }}>
            Temperatura média: {getAverageTemperature(data.temperatures)}°C
          </Text>
          <Text style={{ color: Colors[colorScheme ?? 'light'].text }}>
            Consumo de água: {data.qtdLiters} litros
          </Text>
          
          <LineChartComponent
            title='Variação de Temperatura'
            data={temperatureData}
            fill="#FF6B6B"
            labels={temperatureLabels}
            suffix="°C"
            horizontalPadding={96}
          />
        </PageContainer>
      </ScrollView>
    </SafeAreaView>
  );
}
