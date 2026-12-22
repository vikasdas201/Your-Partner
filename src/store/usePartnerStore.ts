import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { apiRequest } from '../lib/api';
import type { Profile, QueuedAction, Route } from '../types/partner';

interface PartnerState {
    profile: Profile | null;
    assignedRoutes: Route[];
    selectedRoute: Route | null;
    hasHydrated: boolean;
    queue: QueuedAction[];
    isSyncing: boolean;
    lastSyncError: string | null;
    lastSyncedAt: string | null;
    setProfile: (profile: Profile | null) => void;
    setAssignedRoutes: (routes: Route[]) => void;
    setSelectedRoute: (route: Route | null) => void;
    setHasHydrated: (hydrated: boolean) => void;
    clearSession: () => void;
    enqueueAction: (action: QueuedAction) => void;
    clearQueue: () => void;
    flushQueue: () => Promise<void>;
}

export const usePartnerStore = create<PartnerState>()(
    persist(
        (set, get) => ({
            profile: null,
            assignedRoutes: [],
            selectedRoute: null,
            hasHydrated: false,
            queue: [],
            isSyncing: false,
            lastSyncError: null,
            lastSyncedAt: null,

            setProfile: (profile) => set({ profile }),

            setAssignedRoutes: (assignedRoutes) =>
                set((state) => {
                    const currentId = state.selectedRoute?.id;
                    const stillValid = currentId
                        ? assignedRoutes.find((r) => r.id === currentId) ?? null
                        : null;
                    const nextSelected =
                        stillValid ?? (assignedRoutes.length === 1 ? assignedRoutes[0] : null);
                    return { assignedRoutes, selectedRoute: nextSelected };
                }),

            setSelectedRoute: (selectedRoute) => set({ selectedRoute }),

            setHasHydrated: (hasHydrated) => set({ hasHydrated }),

            // Preserve unsynced offline queue so pending field actions are never lost on logout
            clearSession: () =>
                set({
                    profile: null,
                    assignedRoutes: [],
                    selectedRoute: null,
                }),

            enqueueAction: (action) =>
                set((state) => ({
                    queue: state.queue.some((q) => q.id === action.id)
                        ? state.queue
                        : [...state.queue, action],
                })),

            clearQueue: () => set({ queue: [], lastSyncError: null }),

            flushQueue: async () => {
                const { queue, isSyncing, profile } = get();
                if (isSyncing || queue.length === 0 || !profile) return;

                set({ isSyncing: true, lastSyncError: null });
                const remaining: QueuedAction[] = [];
                let syncedAny = false;

                for (let i = 0; i < queue.length; i++) {
                    const item = queue[i];
                    try {
                        if (item.type === 'CREATE_BILL') {
                            await apiRequest('/api/bills', {
                                method: 'POST',
                                body: {
                                    bill_number: item.payload.bill_number,
                                    route_id: item.payload.route_id,
                                    store_id: item.payload.store_id,
                                    client_sync_id: item.id,
                                    items: item.payload.items,
                                },
                            });
                        } else if (item.type === 'CAPTURE_STORE_ADDRESS') {
                            await apiRequest(`/api/stores/${item.payload.store_id}/address`, {
                                method: 'PUT',
                                body: {
                                    address: item.payload.address,
                                    latitude: item.payload.latitude,
                                    longitude: item.payload.longitude,
                                },
                            });
                        } else if (item.type === 'RECORD_PAYMENT') {
                            await apiRequest(`/api/bills/${item.payload.bill_id}/payments`, {
                                method: 'POST',
                                body: {
                                    mode: item.payload.mode,
                                    amount: item.payload.amount,
                                    reference_no: item.payload.reference_no,
                                },
                            });
                        } else if (item.type === 'UPDATE_BILL_STATUS') {
                            await apiRequest(`/api/bills/${item.payload.bill_id}/status`, {
                                method: 'PATCH',
                                body: { status: item.payload.status },
                            });
                        }
                        syncedAny = true;
                    } catch (err) {
                        remaining.push(...queue.slice(i));
                        set({
                            lastSyncError:
                                err instanceof Error ? err.message : 'Failed to sync queued item',
                        });
                        break;
                    }
                }

                set((state) => ({
                    queue: remaining,
                    isSyncing: false,
                    lastSyncedAt: syncedAny ? new Date().toISOString() : state.lastSyncedAt,
                }));
            },
        }),
        {
            name: 'your-partner-storage',
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (state) => ({
                profile: state.profile,
                assignedRoutes: state.assignedRoutes,
                selectedRoute: state.selectedRoute,
                queue: state.queue,
                lastSyncedAt: state.lastSyncedAt,
            }),
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
        }
    )
);
