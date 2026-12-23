import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OrderFooter } from '../../components/AppFooter';
import { cardElevation, LightPalette } from '../../constants/enterpriseTheme';
import { exportAndShareBillPdf } from '../../lib/billPdf';
import {
    cancelBill,
    fetchBillDetail,
    fetchBillsByRoute,
    formatCurrency,
    generateClientSyncId,
} from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { BillSummary } from '../../types/partner';

type BillFilter = 'all' | 'pending' | 'paid';

export default function OrderBoyBillsScreen() {
    const router = useRouter();
    const profile = usePartnerStore((state) => state.profile);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const queue = usePartnerStore((state) => state.queue);
    const isSyncing = usePartnerStore((state) => state.isSyncing);
    const lastSyncError = usePartnerStore((state) => state.lastSyncError);
    const flushQueue = usePartnerStore((state) => state.flushQueue);

    const enqueueAction = usePartnerStore((state) => state.enqueueAction);
    const [bills, setBills] = useState<BillSummary[]>([]);
    const [filter, setFilter] = useState<BillFilter>('all');
    const [loading, setLoading] = useState(Boolean(selectedRoute));
    const [error, setError] = useState<string | null>(null);
    const [exportingId, setExportingId] = useState<string | null>(null);
    const [cancelTarget, setCancelTarget] = useState<BillSummary | null>(null);
    const [cancelReason, setCancelReason] = useState('');
    const [cancelling, setCancelling] = useState(false);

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

    const filteredBills = useMemo(() => {
        if (filter === 'all') return bills;
        return bills.filter((b) => {
            const pending = Math.max(Number(b.grand_total) - Number(b.paid_amount), 0);
            return filter === 'pending' ? pending > 0 : pending === 0;
        });
    }, [bills, filter]);

    const handleExportBill = async (billId: string) => {
        setExportingId(billId);
        try {
            const detail = await fetchBillDetail(billId);
            await exportAndShareBillPdf({
                billNumber: detail.bill_number,
                billedAt: new Date(detail.billed_at).toLocaleString(),
                routeCode: detail.route_code,
                routeName: detail.route_name,
                storeName: detail.store_name,
                storePhone: detail.store_phone,
                storeGstin: detail.store_gstin,
                storeAddress: detail.store_address,
                salespersonName: profile?.full_name ?? 'Order Boy',
                status: detail.status,
                subtotal: Number(detail.subtotal),
                discountTotal: Number(detail.discount_total),
                cgstTotal: Number(detail.cgst_total),
                sgstTotal: Number(detail.sgst_total),
                grandTotal: Number(detail.grand_total),
                paidAmount: Number(detail.paid_amount),
                podReceiverName: detail.pod_receiver_name,
                cancelReason: detail.cancel_reason,
                lines: detail.items.map((it) => ({
                    name: it.name,
                    sku: it.sku,
                    hsnCode: it.hsn_code,
                    qty: it.qty,
                    unit: it.unit,
                    unitPrice: Number(it.unit_price),
                    gstRate: Number(it.gst_rate),
                    discount: 0,
                    lineTax: Number(it.tax_amount),
                    lineTotal: Number(it.line_total),
                })),
            });
        } catch (err) {
            Alert.alert(
                'PDF Export Failed',
                err instanceof Error ? err.message : 'Unable to export bill PDF.'
            );
        } finally {
            setExportingId(null);
        }
    };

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
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="dark" />
            <View style={styles.topBar}>
                <View style={styles.topTitleWrap}>
                    <Pressable onPress={() => router.back()}>
                        <Text style={styles.backText}>← Back</Text>
                    </Pressable>
                    <Text style={styles.topTitle}>Route Ledger</Text>
                </View>
                <Text style={styles.routeTag}>
                    {selectedRoute ? selectedRoute.route_code : '—'}
                </Text>
            </View>

            <View style={styles.segmentWrap}>
                {(['all', 'pending', 'paid'] as BillFilter[]).map((key) => {
                    const active = filter === key;
                    return (
                        <Pressable
                            key={key}
                            style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                            onPress={() => setFilter(key)}
                        >
                            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                                {key === 'all' ? 'All' : key === 'pending' ? 'Pending' : 'Settled'}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            {queue.length > 0 && (
                <View style={styles.syncCard}>
                    <View style={styles.syncInfo}>
                        <Text style={styles.syncTitle}>
                            {queue.length} offline item{queue.length === 1 ? '' : 's'} queued
                        </Text>
                        <Text style={styles.syncSub} numberOfLines={1}>
                            {lastSyncError ?? 'Saved locally · will sync automatically'}
                        </Text>
                    </View>
                    <Pressable
                        style={[styles.uploadBtn, isSyncing && styles.disabled]}
                        onPress={handleUploadAll}
                        disabled={isSyncing}
                    >
                        {isSyncing ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <Text style={styles.uploadBtnText}>Sync</Text>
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
                data={filteredBills}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={loadBills}
                        tintColor={LightPalette.primary}
                    />
                }
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator
                            color={LightPalette.primary}
                            style={{ marginTop: 40 }}
                        />
                    ) : (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyTitle}>No Bills Found</Text>
                            <Text style={styles.emptyText}>
                                Bills matching this filter will appear here.
                            </Text>
                        </View>
                    )
                }
                renderItem={({ item }) => {
                    const pending = Math.max(
                        Number(item.grand_total) - Number(item.paid_amount),
                        0
                    );
                    const isPaid = pending === 0;
                    const isExporting = exportingId === item.id;
                    return (
                        <Pressable
                            style={styles.billCard}
                            onPress={() => handleExportBill(item.id)}
                            disabled={Boolean(exportingId)}
                        >
                            <View style={styles.billHeader}>
                                <Text style={styles.billNo}>{item.bill_number}</Text>
                                <Text
                                    style={[
                                        styles.statusText,
                                        isPaid ? styles.paidText : styles.pendingText,
                                    ]}
                                >
                                    {isPaid ? 'Settled' : `Due ${formatCurrency(pending)}`}
                                </Text>
                            </View>
                            <View style={styles.billRow}>
                                <Text style={styles.storeName} numberOfLines={1}>
                                    {item.store_name}
                                </Text>
                                <Text style={styles.totalText}>
                                    {formatCurrency(item.grand_total)}
                                </Text>
                            </View>
                            <View style={styles.billHeader}>
                                <Text style={styles.dateText}>
                                    {item.status.toUpperCase()} ·{' '}
                                    {new Date(item.billed_at).toLocaleString()}
                                </Text>
                                {isExporting ? (
                                    <ActivityIndicator size="small" color={LightPalette.primary} />
                                ) : (
                                    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                                        {item.status !== 'cancelled' ? (
                                            <Pressable
                                                onPress={() => {
                                                    setCancelTarget(item);
                                                    setCancelReason('');
                                                }}
                                            >
                                                <Text style={{ color: '#dc2626', fontSize: 12, fontWeight: '700' }}>
                                                    Cancel Bill
                                                </Text>
                                            </Pressable>
                                        ) : null}
                                        <Text style={styles.pdfHint}>Share PDF →</Text>
                                    </View>
                                )}
                            </View>
                        </Pressable>
                    );
                }}
            />

            <Modal
                visible={Boolean(cancelTarget)}
                transparent
                animationType="fade"
                onRequestClose={() => setCancelTarget(null)}
            >
                <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 }}>
                    <View style={{ backgroundColor: '#ffffff', borderRadius: 16, padding: 18, gap: 12 }}>
                        <Text style={{ fontSize: 17, fontWeight: '800', color: LightPalette.ink }}>
                            Cancel {cancelTarget?.bill_number}?
                        </Text>
                        <Text style={{ fontSize: 12, color: LightPalette.textMuted }}>
                            Stock will be restored and unpaid credit reversed automatically.
                        </Text>
                        <TextInput
                            style={{
                                borderWidth: 1,
                                borderColor: LightPalette.border,
                                borderRadius: 12,
                                paddingHorizontal: 12,
                                paddingVertical: 10,
                                fontSize: 14,
                                color: LightPalette.ink,
                            }}
                            value={cancelReason}
                            onChangeText={setCancelReason}
                            placeholder="Reason (e.g. Duplicate order, store closed)"
                        />
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <Pressable
                                style={{ flex: 1, paddingVertical: 11, borderRadius: 10, borderWidth: 1, borderColor: LightPalette.border, alignItems: 'center' }}
                                onPress={() => setCancelTarget(null)}
                            >
                                <Text style={{ color: LightPalette.textMuted, fontWeight: '700' }}>Back</Text>
                            </Pressable>
                            <Pressable
                                style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: '#dc2626', alignItems: 'center' }}
                                disabled={cancelling}
                                onPress={async () => {
                                    if (!cancelTarget) return;
                                    if (!cancelReason.trim()) {
                                        Alert.alert('Reason Required', 'Enter why this bill is being cancelled.');
                                        return;
                                    }
                                    setCancelling(true);
                                    try {
                                        await cancelBill(cancelTarget.id, cancelReason.trim());
                                        setBills((prev) =>
                                            prev.map((b) =>
                                                b.id === cancelTarget.id ? { ...b, status: 'cancelled' } : b
                                            )
                                        );
                                        setCancelTarget(null);
                                        Alert.alert('Cancelled', 'Bill voided, stock & credit restored.');
                                    } catch {
                                        enqueueAction({
                                            id: generateClientSyncId('cancel'),
                                            type: 'CANCEL_BILL',
                                            createdAt: new Date().toISOString(),
                                            payload: { bill_id: cancelTarget.id, reason: cancelReason.trim() },
                                        });
                                        setCancelTarget(null);
                                        Alert.alert('Queued Offline', 'Cancellation saved offline.');
                                    } finally {
                                        setCancelling(false);
                                    }
                                }}
                            >
                                <Text style={{ color: '#ffffff', fontWeight: '800' }}>
                                    {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                                </Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            {queue.length === 0 && (
                <View style={styles.bottomSyncBar}>
                    <Text style={styles.bottomSyncText}>All records synced</Text>
                    <Text style={styles.bottomSyncCount}>0 pending</Text>
                </View>
            )}
            <OrderFooter active="bills" />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: LightPalette.bg },
    topBar: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    topTitleWrap: { gap: 1 },
    backText: { color: LightPalette.primaryText, fontSize: 12, fontWeight: '600' },
    topTitle: { color: LightPalette.text, fontSize: 20, fontWeight: '700' },
    routeTag: {
        color: LightPalette.textMuted,
        fontSize: 12,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    segmentWrap: {
        flexDirection: 'row',
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: '#e2e8f0',
        borderRadius: 12,
        padding: 3,
    },
    segmentBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 9,
        alignItems: 'center',
    },
    segmentBtnActive: {
        backgroundColor: LightPalette.surface,
        ...cardElevation,
    },
    segmentText: { color: LightPalette.textSecondary, fontSize: 12, fontWeight: '600' },
    segmentTextActive: { color: LightPalette.text, fontWeight: '700' },
    syncCard: {
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: LightPalette.warningSoft,
        borderColor: LightPalette.warningBorder,
        borderWidth: 1,
        borderRadius: 14,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    syncInfo: { flex: 1, gap: 1 },
    syncTitle: { color: '#78350f', fontSize: 13, fontWeight: '700' },
    syncSub: { color: LightPalette.warningText, fontSize: 11 },
    uploadBtn: {
        backgroundColor: LightPalette.ink,
        borderRadius: 9,
        paddingHorizontal: 14,
        paddingVertical: 8,
        minWidth: 64,
        alignItems: 'center',
    },
    uploadBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
    disabled: { opacity: 0.65 },
    errorBox: {
        marginHorizontal: 16,
        marginBottom: 10,
        backgroundColor: LightPalette.dangerSoft,
        borderColor: LightPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    errorText: { color: LightPalette.dangerText, fontSize: 12 },
    listContent: { paddingHorizontal: 16, paddingBottom: 80, gap: 10 },
    emptyCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 6,
    },
    emptyTitle: { color: LightPalette.text, fontSize: 15, fontWeight: '700' },
    emptyText: { color: LightPalette.textMuted, fontSize: 13 },
    billCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 5,
        ...cardElevation,
    },
    billHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    billNo: {
        color: LightPalette.text,
        fontSize: 13,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    statusText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
    pendingText: { color: LightPalette.warningText },
    paidText: { color: LightPalette.primaryText },
    billRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    storeName: { flex: 1, color: LightPalette.textSecondary, fontSize: 13 },
    totalText: {
        color: LightPalette.text,
        fontSize: 14,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    dateText: { color: LightPalette.textFaint, fontSize: 11 },
    pdfHint: { color: LightPalette.primaryText, fontSize: 11, fontWeight: '700' },
    bottomSyncBar: {
        marginHorizontal: 16,
        marginBottom: 20,
        backgroundColor: LightPalette.primarySoft,
        borderWidth: 1,
        borderColor: LightPalette.primaryBorder,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    bottomSyncText: { color: LightPalette.primaryText, fontSize: 12, fontWeight: '600' },
    bottomSyncCount: {
        color: LightPalette.primaryText,
        fontSize: 11,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
});
