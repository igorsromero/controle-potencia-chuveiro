import React, { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useShowerSync } from '@/hooks/useShowerSync';
import { useAuth } from '@/app/context/AuthContext';

interface SyncManagerProps {
  children: React.ReactNode;
}

/**
 * Componente que gerencia a sincronização automática de banhos
 * Sincroniza quando:
 * - App é aberto (primeiro render com usuário logado)
 * - App volta do background (AppState 'active')
 */
export function SyncManager({ children }: SyncManagerProps) {
  const { syncPendingShowers, isSyncing } = useShowerSync();
  const { isAuthenticated, isLoading } = useAuth();
  const hasInitialSync = useRef(false);
  const appState = useRef(AppState.currentState);

  // Sincronização inicial ao abrir o app
  useEffect(() => {
    if (isLoading) return;
    
    if (isAuthenticated && !hasInitialSync.current) {
      hasInitialSync.current = true;
      console.log('📥 Iniciando sincronização inicial...');
      syncPendingShowers(true);
    }
  }, [isAuthenticated, isLoading, syncPendingShowers]);

  // Sincronização quando app volta do background
  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active' &&
        isAuthenticated &&
        !isSyncing
      ) {
        console.log('📥 App voltou do background, sincronizando...');
        syncPendingShowers(true);
      }
      
      appState.current = nextAppState;
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
    };
  }, [isAuthenticated, isSyncing, syncPendingShowers]);

  // Reseta flag quando usuário desloga
  useEffect(() => {
    if (!isAuthenticated) {
      hasInitialSync.current = false;
    }
  }, [isAuthenticated]);

  return <>{children}</>;
}
