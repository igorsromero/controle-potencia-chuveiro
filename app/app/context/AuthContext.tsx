import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ============================================
// TIPOS
// ============================================

export interface User {
  id: number;
  name: string;
  email: string;
  password: string; // Em produção, usar hash
  createdAt: string;
}

interface AuthContextData {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (name: string, email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateUser: (data: Partial<User>) => Promise<boolean>;
  resetPassword: (email: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
}

// ============================================
// CONTEXT
// ============================================

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

const USERS_KEY = '@shower_app:users';
const CURRENT_USER_KEY = '@shower_app:current_user';

// ============================================
// PROVIDER
// ============================================

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Carrega usuário logado ao iniciar
  useEffect(() => {
    loadStoredUser();
  }, []);

  const loadStoredUser = async () => {
    try {
      const storedUser = await AsyncStorage.getItem(CURRENT_USER_KEY);
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } catch (error) {
      console.error('Erro ao carregar usuário:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Busca lista de usuários cadastrados
  const getUsers = async (): Promise<User[]> => {
    try {
      const usersData = await AsyncStorage.getItem(USERS_KEY);
      return usersData ? JSON.parse(usersData) : [];
    } catch {
      return [];
    }
  };

  // Salva lista de usuários
  const saveUsers = async (users: User[]) => {
    await AsyncStorage.setItem(USERS_KEY, JSON.stringify(users));
  };

  // ============================================
  // LOGIN
  // ============================================
  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const users = await getUsers();
      const foundUser = users.find(
        u => u.email.toLowerCase() === email.toLowerCase() && u.password === password
      );

      if (!foundUser) {
        return { success: false, error: 'Email ou senha incorretos' };
      }

      // Salva usuário logado
      await AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(foundUser));
      setUser(foundUser);

      return { success: true };
    } catch (error) {
      return { success: false, error: 'Erro ao fazer login' };
    }
  };

  // ============================================
  // REGISTRO
  // ============================================
  const register = async (name: string, email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      // Validações
      if (!name.trim()) {
        return { success: false, error: 'Nome é obrigatório' };
      }
      if (!email.trim() || !email.includes('@')) {
        return { success: false, error: 'Email inválido' };
      }
      if (password.length < 4) {
        return { success: false, error: 'Senha deve ter pelo menos 4 caracteres' };
      }

      const users = await getUsers();

      // Verifica se email já existe
      const emailExists = users.some(u => u.email.toLowerCase() === email.toLowerCase());
      if (emailExists) {
        return { success: false, error: 'Este email já está cadastrado' };
      }

      // Cria novo usuário
      const newUser: User = {
        id: users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1,
        name: name.trim(),
        email: email.toLowerCase().trim(),
        password, // Em produção, fazer hash
        createdAt: new Date().toISOString(),
      };

      // Salva usuário na lista
      await saveUsers([...users, newUser]);

      // Loga automaticamente
      await AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(newUser));
      setUser(newUser);

      return { success: true };
    } catch (error) {
      return { success: false, error: 'Erro ao criar conta' };
    }
  };

  // ============================================
  // REDEFINIR SENHA
  // ============================================
  const resetPassword = async (email: string, newPassword: string): Promise<{ success: boolean; error?: string }> => {
    try {
      if (newPassword.length < 4) {
        return { success: false, error: 'Senha deve ter pelo menos 4 caracteres' };
      }

      const users = await getUsers();
      const userIndex = users.findIndex(u => u.email.toLowerCase() === email.toLowerCase().trim());

      if (userIndex === -1) {
        return { success: false, error: 'Email não encontrado' };
      }

      users[userIndex] = { ...users[userIndex], password: newPassword };
      await saveUsers(users);

      return { success: true };
    } catch {
      return { success: false, error: 'Erro ao redefinir senha' };
    }
  };

  // ============================================
  // LOGOUT
  // ============================================
  const logout = async () => {
    await AsyncStorage.removeItem(CURRENT_USER_KEY);
    setUser(null);
  };

  // ============================================
  // ATUALIZAR USUÁRIO
  // ============================================
  const updateUser = async (data: Partial<User>): Promise<boolean> => {
    if (!user) return false;

    try {
      const users = await getUsers();
      const updatedUser = { ...user, ...data };
      
      // Atualiza na lista
      const updatedUsers = users.map(u => u.id === user.id ? updatedUser : u);
      await saveUsers(updatedUsers);

      // Atualiza usuário logado
      await AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(updatedUser));
      setUser(updatedUser);

      return true;
    } catch {
      return false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
        updateUser,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ============================================
// HOOK
// ============================================

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return context;
}
