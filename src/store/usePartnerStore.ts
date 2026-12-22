import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { supabase } from '../lib/supabase';
import type { Profile, QueuedAction, Route } from '../types/partner';

interface PartnerState {
    profile: Profile | null;
    assignedRoutes: Route[];
    selectedRoute: Route | null;
    hasHydrated: boolean;
    queue: QueuedAction[];
    isSyncing: boolean;
    lastSyncError: string | null;
    setProfile: (profile: Profile | null) => void;
    setAssignedRoutes: (routes: Route[]) => void;
    setSelectedRoute: (route: Route | null) => void;
    setHasHydrated: (hydrated: boolean) => void;
    clearSession: () => void;
    enqueueAction: (action: QueuedAction) => void;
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

            // Preserve unsynced offline queue so pending field bills are never lost on logout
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

            flushQueue: async () => {
                const { queue, isSyncing } = get();
                if (isSyncing || queue.length === 0) return;

                set({ isSyncing: true, lastSyncError: null });
                const remaining: QueuedAction[] = [];

                for (const item of queue) {
                    try {
                        if (item.type === 'CREATE_BILL') {
                            const { error } = await supabase.rpc('create_bill_and_deduct_stock', {
                                p_bill_number: item.payload.bill_number,
                                p_route_id: item.payload.route_id,
                                p_store_id: item.payload.store_id,
                                p_client_sync_id: item.id,
                                p_items: item.payload.items,
                            });
                            if (error) throw error;
                        } else if (item.type === 'CAPTURE_STORE_ADDRESS') {
                            const { error } = await supabase
                                .from('stores')
                                .update({
                                    address: item.payload.address,
                                    latitude: item.payload.latitude,
                                    longitude: item.payload.longitude,
                                    address_verified: true,
                                    address_captured_by: item.payload.captured_by,
                                    address_captured_at: new Date().toISOString(),
                                })
                                .eq('id', item.payload.store_id);
                            if (error) throw error;
                        }
                    } catch (err) {
                        remaining.push(item);
                        set({
                            lastSyncError:
                                err instanceof Error ? err.message : 'Failed to sync queued item',
                        });
                        const idx = queue.indexOf(item);
                        remaining.push(...queue.slice(idx + 1));
                        break;
                    }
                }

                set({ queue: remaining, isSyncing: false });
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
            }),
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
        }
    )
);
