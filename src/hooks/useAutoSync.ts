import * as Network from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { usePartnerStore } from '../store/usePartnerStore';

function isOnline(state: Network.NetworkState): boolean {
    return Boolean(state.isConnected && state.isInternetReachable !== false);
}

/**
 * Automatically flushes the persisted offline write queue when network
 * connectivity returns or the app returns to the foreground.
 */
export function useAutoSync(enabled: boolean): void {
    const queueLength = usePartnerStore((state) => state.queue.length);

    useEffect(() => {
        if (!enabled || queueLength === 0) return;

        const tryFlush = () => {
            Network.getNetworkStateAsync()
                .then((net) => {
                    if (isOnline(net)) {
                        return usePartnerStore.getState().flushQueue();
                    }
                    return undefined;
                })
                .catch(() => {
                    // Ignore transient network query errors
                });
        };

        tryFlush();

        const netSub = Network.addNetworkStateListener((net) => {
            if (isOnline(net)) {
                usePartnerStore.getState().flushQueue().catch(() => {});
            }
        });

        const appSub = AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') {
                tryFlush();
            }
        });

        return () => {
            netSub.remove();
            appSub.remove();
        };
    }, [enabled, queueLength]);
}
