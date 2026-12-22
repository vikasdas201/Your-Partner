import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchBillsByRoute, formatCurrency } from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { BillSummary } from '../../types/partner';

export default function OrderBoyBillsScreen() {
    const router = useRouter();
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const queue = usePartnerStore((state) => state.queue);
    const isSyncing = usePartnerStore((state) => state.isSyncing);
    const lastSyncError = usePartnerStore((state) => state.lastSyncError);
    const flushQueue = usePartnerStore((state) => state.flushQueue);

    const [bills, setBills] = useState<BillSummary[]>([]);
    const [loading, setLoading] = useState(Boolean(selectedRoute));
    const [error, setError] = useState<string | null>(null);

    const loadBills = useCallback(async () => {
        if (!selectedRoute) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const data = await fetchBillsByRoute(selectedRoute.id);
            setBills(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load bills.');
        } finally {
            setLoading(false);
        }
    }, [selectedRoute]);

    useEffect(() => {
        if (!selectedRoute) {
            return;
        }
        let active = true;
        fetchBillsByRoute(selectedRoute.id)
            .then((data) => {
                if (!active) return;
                setBills(data);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load bills.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [selectedRoute]);

    const handleUploadAll = async () => {
        await flushQueue();
        const remaining = usePartnerStore.getState().queue.length;
        const syncErr = usePartnerStore.getState().lastSyncError;
        if (remaining === 0) {
            Alert.alert('Uploaded', 'All offline bills and updates synced to server.');
            loadBills();
        } else {
            Alert.alert(
                'Upload Incomplete',
                syncErr ?? `${remaining} item(s) still waiting to sync.`
            );
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()} style={styles.backButton}>
                    <Text style={styles.backText}>← Back</Text>
                </Pressable>
                <View style={styles.topTitleWrap}>
                    <Text style={styles.topTitle}>Route Bills</Text>
                    <Text style={styles.topSubtitle}>
                        {selectedRoute
                            ? `${selectedRoute.route_code} — ${selectedRoute.name}`
                            : 'No route selected'}
                    </Text>
                </View>
            </View>

            {queue.length > 0 && (
                <View style={styles.syncCard}>
                    <View style={styles.syncInfo}>
                        <Text style={styles.syncTitle}>
                            Offline Queue ({queue.length})
                        </Text>
                        <Text style={styles.syncSub}>
                            {lastSyncError ?? 'Pending upload to Spring Boot server'}
                        </Text>
                    </View>
                    <Pressable
                        style={[styles.uploadBtn, isSyncing && styles.disabled]}
                        onPress={handleUploadAll}
                        disabled={isSyncing}
                    >
                        {isSyncing ? (
                            <ActivityIndicator size="small" color="#0f172a" />
                        ) : (
                            <Text style={styles.uploadBtnText}>Upload All</Text>
                        )}
                    </Pressable>
                </View>
            )}

            {error && (
                <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            <FlatList
                data={bills}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={loadBills}
                        tintColor="#22c55e"
                    />
                }
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator color="#22c55e" style={{ marginTop: 40 }} />
                    ) : (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyTitle}>No Bills Yet</Text>
                            <Text style={styles.emptyText}>
                                Bills placed on this route will appear here.
                            </Text>
                        </View>
                    )
                }
                renderItem={({ item }) => {
                    const pending = Math.max(
                        Number(item.grand_total) - Number(item.paid_amount),
                        0
                    );
                    return (
                        <View style={styles.billCard}>
                            <View style={styles.billHeader}>
                                <Text style={styles.billNo}>{item.bill_number}</Text>
                                <View style={styles.statusBadge}>
                                    <Text style={styles.statusText}>
                                        {item.status.toUpperCase()}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.storeName}>{item.store_name}</Text>
                            <View style={styles.amountsRow}>
                                <Text style={styles.totalText}>
                                    Total: {formatCurrency(item.grand_total)}
                                </Text>
                                <Text
                                    style={[
                                        styles.pendingText,
                                        pending === 0 && styles.paidText,
                                    ]}
                                >
                                    {pending === 0
                                        ? 'Paid'
                                        : `Pending: ${formatCurrency(pending)}`}
                                </Text>
                            </View>
                            <Text style={styles.dateText}>
                                {new Date(item.billed_at).toLocaleString()}
                            </Text>
                        </View>
                    );
                }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#0f172a' },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 10,
    },
    backButton: { paddingVertical: 6, paddingRight: 4 },
    backText: { color: '#4ade80', fontSize: 14, fontWeight: '600' },
    topTitleWrap: { flex: 1 },
    topTitle: { color: '#f8fafc', fontSize: 18, fontWeight: '700' },
    topSubtitle: { color: '#94a3b8', fontSize: 12 },
    syncCard: {
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderColor: '#f59e0b',
        borderWidth: 1,
        borderRadius: 14,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    syncInfo: { flex: 1, gap: 2 },
    syncTitle: { color: '#fbbf24', fontSize: 14, fontWeight: '700' },
    syncSub: { color: '#fde68a', fontSize: 12 },
    uploadBtn: {
        backgroundColor: '#f59e0b',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        minWidth: 92,
        alignItems: 'center',
    },
    uploadBtnText: { color: '#0f172a', fontSize: 13, fontWeight: '700' },
    disabled: { opacity: 0.65 },
    errorBox: {
        marginHorizontal: 16,
        marginBottom: 10,
        backgroundColor: 'rgba(239, 68, 68, 0.14)',
        borderColor: '#ef4444',
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    errorText: { color: '#fca5a5', fontSize: 12 },
    listContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
    emptyCard: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 20,
        borderWidth: 1,
        borderColor: '#334155',
        gap: 6,
    },
    emptyTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
    emptyText: { color: '#94a3b8', fontSize: 13 },
    billCard: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: '#334155',
        gap: 6,
    },
    billHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    billNo: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
    statusBadge: {
        backgroundColor: 'rgba(56, 189, 248, 0.15)',
        borderWidth: 1,
        borderColor: '#38bdf8',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    statusText: { color: '#7dd3fc', fontSize: 10, fontWeight: '700' },
    storeName: { color: '#cbd5e1', fontSize: 14, fontWeight: '600' },
    amountsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    totalText: { color: '#f8fafc', fontSize: 13, fontWeight: '600' },
    pendingText: { color: '#fbbf24', fontSize: 13, fontWeight: '700' },
    paidText: { color: '#4ade80' },
    dateText: { color: '#64748b', fontSize: 11 },
});
