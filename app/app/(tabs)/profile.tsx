import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/Colors';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/app/context/AuthContext';

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const router = useRouter();
  const { user, logout, updateUser } = useAuth();
  
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Erro', 'Nome não pode estar vazio');
      return;
    }
    
    const success = await updateUser({ name: name.trim() });
    if (success) {
      setIsEditing(false);
      Alert.alert('Sucesso', 'Perfil atualizado!');
    } else {
      Alert.alert('Erro', 'Não foi possível atualizar o perfil');
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Sair',
      'Tem certeza que deseja sair da sua conta?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sair', style: 'destructive', onPress: logout },
      ]
    );
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('pt-BR');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <ThemedText type="title" color={colors.text}>
            Minha Conta
          </ThemedText>
        </View>

        {/* Avatar */}
        <View style={styles.avatarContainer}>
          <View style={[styles.avatar, { backgroundColor: colors.tint }]}>
            <Text style={styles.avatarText}>
              {user?.name?.charAt(0).toUpperCase() || '?'}
            </Text>
          </View>
          <ThemedText type="subtitle" color={colors.text} style={styles.userName}>
            {user?.name}
          </ThemedText>
          <ThemedText color={colors.icon} style={styles.userEmail}>
            {user?.email}
          </ThemedText>
        </View>

        {/* Info Card */}
        <View style={[styles.card, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}>
          <ThemedText type="subtitle" color={colors.text} style={styles.cardTitle}>
            Informações do Perfil
          </ThemedText>

          {/* Nome */}
          <View style={styles.infoRow}>
            <View style={styles.infoLabel}>
              <Ionicons name="person-outline" size={20} color={colors.icon} />
              <ThemedText color={colors.icon} style={styles.label}>Nome</ThemedText>
            </View>
            {isEditing ? (
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.icon }]}
                value={name}
                onChangeText={setName}
                autoFocus
              />
            ) : (
              <ThemedText color={colors.text} style={styles.value}>{user?.name}</ThemedText>
            )}
          </View>

          {/* Email */}
          <View style={styles.infoRow}>
            <View style={styles.infoLabel}>
              <Ionicons name="mail-outline" size={20} color={colors.icon} />
              <ThemedText color={colors.icon} style={styles.label}>Email</ThemedText>
            </View>
            <ThemedText color={colors.text} style={styles.value}>{user?.email}</ThemedText>
          </View>

          {/* Data de criação */}
          <View style={styles.infoRow}>
            <View style={styles.infoLabel}>
              <Ionicons name="calendar-outline" size={20} color={colors.icon} />
              <ThemedText color={colors.icon} style={styles.label}>Membro desde</ThemedText>
            </View>
            <ThemedText color={colors.text} style={styles.value}>
              {user?.createdAt ? formatDate(user.createdAt) : '-'}
            </ThemedText>
          </View>

          {/* Botão Editar/Salvar */}
          {isEditing ? (
            <View style={styles.editButtons}>
              <TouchableOpacity
                style={[styles.cancelButton, { borderColor: colors.icon }]}
                onPress={() => {
                  setName(user?.name || '');
                  setIsEditing(false);
                }}
              >
                <Text style={[styles.cancelButtonText, { color: colors.icon }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, { backgroundColor: colors.tint }]}
                onPress={handleSave}
              >
                <Text style={styles.saveButtonText}>Salvar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.editButton, { borderColor: colors.tint }]}
              onPress={() => setIsEditing(true)}
            >
              <Ionicons name="pencil" size={18} color={colors.tint} />
              <Text style={[styles.editButtonText, { color: colors.tint }]}>Editar Perfil</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Settings Button */}
        <TouchableOpacity
          style={[styles.settingsButton, { backgroundColor: colorScheme === 'dark' ? '#2a2a2a' : '#f5f5f5' }]}
          onPress={() => router.push('/settings')}
        >
          <View style={styles.settingsInfo}>
            <Ionicons name="settings-outline" size={24} color={colors.tint} />
            <ThemedText color={colors.text} style={styles.settingsText}>Configurações</ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.icon} />
        </TouchableOpacity>

        {/* Logout Button */}
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <Ionicons name="log-out-outline" size={24} color="#e74c3c" />
          <Text style={styles.logoutText}>Sair da Conta</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
  },
  header: {
    marginBottom: 24,
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatarText: {
    fontSize: 40,
    fontWeight: 'bold',
    color: '#fff',
  },
  userName: {
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
  },
  card: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
  },
  cardTitle: {
    marginBottom: 20,
  },
  infoRow: {
    marginBottom: 16,
  },
  infoLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  label: {
    marginLeft: 8,
    fontSize: 12,
  },
  value: {
    fontSize: 16,
    marginLeft: 28,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    marginLeft: 28,
  },
  editButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  saveButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '600',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    gap: 8,
    marginTop: 8,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  settingsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  settingsText: {
    fontSize: 16,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  logoutText: {
    color: '#e74c3c',
    fontSize: 16,
    fontWeight: '500',
  },
});
