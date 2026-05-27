import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { PageContainer } from '@/layouts/styles';
import { useColorScheme, ScrollView, RefreshControl, ActivityIndicator, View, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import HistoryCard from '@/components/HistoryCard/HistoryCard';
import { useHistory, useData } from '@/app/context/DataContext';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';

export default function HistoryScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { history, isLoading, error, refresh } = useHistory();
  const { clearAllHistory } = useData();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  const handleClearHistory = () => {
    Alert.alert(
      'Limpar Histórico',
      'Tem certeza que deseja apagar todo o histórico de banhos? Esta ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { 
          text: 'Limpar Tudo', 
          style: 'destructive',
          onPress: async () => {
            const success = await clearAllHistory();
            if (success) {
              Alert.alert('Sucesso', 'Histórico limpo com sucesso!');
            } else {
              Alert.alert('Erro', 'Não foi possível limpar o histórico.');
            }
          }
        },
      ]
    );
  };

  if (isLoading && history.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.tint} />
          <ThemedText color={colors.text} style={styles.loadingText}>
            Carregando histórico...
          </ThemedText>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView 
        contentContainerStyle={{ padding: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tint}
          />
        }
      >
        <PageContainer>
          <View style={styles.header}>
            <ThemedText type='title' color={colors.text}>Histórico</ThemedText>
            {history.length > 0 && (
              <TouchableOpacity 
                style={styles.clearButton}
                onPress={handleClearHistory}
              >
                <Ionicons name="trash-outline" size={22} color="#e74c3c" />
              </TouchableOpacity>
            )}
          </View>
          
          {error && (
            <ThemedText color="#e74c3c" style={styles.errorText}>
              {error}
            </ThemedText>
          )}
          
          {history.length === 0 ? (
            <View style={styles.emptyState}>
              <ThemedText color={colors.icon} style={styles.emptyText}>
                Nenhum banho registrado ainda.
              </ThemedText>
              <ThemedText color={colors.icon} style={styles.emptySubtext}>
                Inicie um novo banho na aba "Banho" para começar a registrar.
              </ThemedText>
            </View>
          ) : (
            [...history].reverse().map((item) => (
              <HistoryCard key={item.id} data={item} />
            ))
          )}
        </PageContainer>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  clearButton: {
    padding: 8,
  },
  loadingText: {
    marginTop: 16,
  },
  errorText: {
    marginBottom: 16,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  emptyText: {
    fontSize: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    textAlign: 'center',
    opacity: 0.7,
  },
});
