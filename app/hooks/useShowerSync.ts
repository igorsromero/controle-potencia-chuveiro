import { useCallback, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';

interface SyncState {
  isSyncing: boolean;
  lastSyncAt: Date | null;
  pendingCount: number;
  error: string | null;
}

export function useShowerSync() {
  const { user } = useAuth();
  const [syncState, setSyncState] = useState<SyncState>({
    isSyncing: false,
    lastSyncAt: null,
    pendingCount: 0,
    error: null,
  });

  /**
   * Sincroniza banhos pendentes do ESP32 para o app
   * NOTA: Funcionalidade simplificada - agora usa /banho/ultimo via shower.tsx
   */
  const syncPendingShowers = useCallback(async (showAlert = true): Promise<number> => {
    if (!user) {
      console.log('Usuário não logado, pulando sincronização');
      return 0;
    }

    // Sincronização agora é feita via /banho/ultimo no shower.tsx
    // Este hook é mantido por compatibilidade mas não faz chamadas de rede
    console.log('[SYNC] Sincronização automática desabilitada - usar botão "Atualizar" na tela de banho');
    
    setSyncState(prev => ({ 
      ...prev, 
      isSyncing: false, 
      lastSyncAt: new Date(),
      pendingCount: 0,
    }));

    return 0;
  }, [user]);

  /**
   * Verifica quantos banhos estão pendentes (sem sincronizar)
   * NOTA: Simplificado - agora retorna 0, sincronização via /banho/ultimo
   */
  const checkPendingCount = useCallback(async (): Promise<number> => {
    // Com a arquitetura RAM-only, só existe "último banho"
    // Não há mais fila de pendentes
    setSyncState(prev => ({ ...prev, pendingCount: 0 }));
    return 0;
  }, []);

  return {
    ...syncState,
    syncPendingShowers,
    checkPendingCount,
  };
}
