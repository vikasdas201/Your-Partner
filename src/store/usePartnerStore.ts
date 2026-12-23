import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { apiRequest } from '../lib/api';
import type { Profile, QueuedAction, Route } from '../types/partner';

const MAX_AUTO_ATTEMPTS = 3;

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
    removeQueueItem: (id: string) => void;
    retryQueueItem: (id: string) => Promise<void>;
    retryAllFailed: () => Promise<void>;
    clearQueue: () => void;
    flushQueue: () => Promise<void>;
}

async function executeQueuedAction(item: QueuedAction): Promise<void> {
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
    } else if (item.type === 'CREATE_STORE') {
        await apiRequest('/api/stores', {
            method: 'POST',
            body: item.payload,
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
    } else if (item.type === 'RECORD_RETURN') {
        await apiRequest(`/api/bills/${item.payload.bill_id}/returns`, {
            method: 'POST',
            body: {
                inventory_id: item.payload.inventory_id,
                qty: item.payload.qty,
            },
        });
    } else if (item.type === 'UPDATE_BILL_STATUS') {
        await apiRequest(`/api/bills/${item.payload.bill_id}/status`, {
            method: 'PATCH',
            body: { status: item.payload.status },
        });
    } else if (item.type === 'CANCEL_BILL') {
        await apiRequest(`/api/bills/${item.payload.bill_id}/cancel`, {
            method: 'POST',
            body: { reason: item.payload.reason },
        });
    } else if (item.type === 'SUBMIT_POD') {
        await apiRequest(`/api/bills/${item.payload.bill_id}/pod`, {
            method: 'POST',
            body: {
                receiver_name: item.payload.receiver_name,
                photo_uri: item.payload.photo_uri,
                signature_svg: item.payload.signature_svg,
                latitude: item.payload.latitude,
                longitude: item.payload.longitude,
            },
        });
    } else if (item.type === 'LOG_EXPENSE') {
        await apiRequest('/api/delivery/expenses', {
            method: 'POST',
            body: item.payload,
        });
    }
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
                        : [...state.queue, { ...action, attempts: 0, failed: false, lastError: null }],
                })),

            removeQueueItem: (id) =>
                set((state) => ({
                    queue: state.queue.filter((item) => item.id !== id),
                })),

            retryQueueItem: async (id) => {
                set((state) => ({
                    queue: state.queue.map((item) =>
                        item.id === id ? { ...item, failed: false, attempts: 0, lastError: null } : item
                    ),
                }));
                await get().flushQueue();
            },

            retryAllFailed: async () => {
                set((state) => ({
                    queue: state.queue.map((item) => ({
                        ...item,
                        failed: false,
                        attempts: 0,
                        lastError: null,
                    })),
                }));
                await get().flushQueue();
            },

            clearQueue: () => set({ queue: [], lastSyncError: null }),

            flushQueue: async () => {
                const { queue, isSyncing, profile } = get();
                if (isSyncing || queue.length === 0 || !profile) return;

                set({ isSyncing: true, lastSyncError: null });
                const remaining: QueuedAction[] = [];
                let syncedAny = false;
                let lastErr: string | null = null;

                // Non-blocking sync: if one item fails, keep processing independent items
                for (const item of queue) {
                    if (item.failed) {
                        remaining.push(item);
                        continue;
                    }
                    try {
                        await executeQueuedAction(item);
                        syncedAny = true;
                    } catch (err) {
                        const message =
                            err instanceof Error ? err.message : 'Failed to sync queued item';
                        const attempts = (item.attempts ?? 0) + 1;
                        lastErr = message;
                        remaining.push({
                            ...item,
                            attempts,
                            lastError: message,
                            failed: attempts >= MAX_AUTO_ATTEMPTS,
                        });
                    }
                }

                set((state) => ({
                    queue: remaining,
                    isSyncing: false,
                    lastSyncError: lastErr,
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
