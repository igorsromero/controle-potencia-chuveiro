import { Text, TouchableOpacity } from 'react-native';
import { Card } from '../Card/Card';
import { formatDate } from '@/app/utils/formatDate';
import { getTimeIntervalInMinutes } from '@/app/utils/getTimeInterval';
import { getAverageTemperature } from '@/app/utils/getAverageTemperature';
import { useRouter } from 'expo-router';
import { HistoryCardProps } from '@/app/types/types';

export default function HistoryCard({ data }: HistoryCardProps) {
  const router = useRouter();
  const date = formatDate(data.startDate);
  const duration = getTimeIntervalInMinutes(data.startDate, data.endDate);
  const temperature = getAverageTemperature(data.temperatures);

  return (
    <Card
      title={date}
      SidePanel={
        <TouchableOpacity onPress={() => router.push(`/historyDetails/${data.id}`)}>
          <Text>Ver detalhes</Text>
        </TouchableOpacity>
      }
    >
      <Text>Duração: {duration} minutos</Text>
      <Text>Temperatura média: {temperature}°C</Text>
      <Text>Consumo de água: {data.qtdLiters} litros</Text>
    </Card>
  );
}
