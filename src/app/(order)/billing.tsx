import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../lib/api';
import { type BillPdfPayload, exportAndShareBillPdf } from '../../lib/billPdf';
import {
    createBill,
    fetchInventory,
    formatCurrency,
    generateBillNumber,
    generateClientSyncId,
} from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { InventoryItem } from '../../types/partner';

interface CartEntry {
    qty: number;
    discount: number;
}

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

export default function OrderBoyBillingScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{
        storeId: string;
        storeName: string;
        storePhone?: string;
        storeGstin?: string;
        storeAddress?: string;
    }>();

    const profile = usePartnerStore((state) => state.profile);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const enqueueAction = usePartnerStore((state) => state.enqueueAction);

    const [items, setItems] = useState<InventoryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState<Record<string, CartEntry>>({});
    const [submitting, setSubmitting] = useState(false);

    const loadInventory = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await fetchInventory();
            setItems(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load catalog.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        fetchInventory()
            .then((data) => {
                if (!active) return;
                setItems(data);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load catalog.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return items;
        return items.filter(
            (i) =>
                i.name.toLowerCase().includes(q) ||
                i.sku.toLowerCase().includes(q) ||
                (i.hsn_code ?? '').toLowerCase().includes(q)
        );
    }, [items, search]);

    const setQty = (item: InventoryItem, nextQty: number) => {
        const clamped = Math.max(0, Math.min(nextQty, item.stock_qty));
        setCart((prev) => {
            if (clamped === 0) {
                const copy = { ...prev };
                delete copy[item.id];
                return copy;
            }
            return {
                ...prev,
                [item.id]: { qty: clamped, discount: prev[item.id]?.discount ?? 0 },
            };
        });
    };

    const setDiscount = (itemId: string, raw: string) => {
        const parsed = parseFloat(raw);
        const value = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
        setCart((prev) => {
            const existing = prev[itemId];
            if (!existing) return prev;
            return { ...prev, [itemId]: { ...existing, discount: value } };
        });
    };

    const summary = useMemo(() => {
        let subtotal = 0;
        let taxTotal = 0;
        let discountTotal = 0;
        let lineCount = 0;

        const pdfLines: BillPdfPayload['lines'] = [];
        const apiLines: { inventory_id: string; qty: number; discount?: number }[] = [];

        for (const item of items) {
            const entry = cart[item.id];
            if (!entry || entry.qty <= 0) continue;

            const price = Number(item.selling_price);
            const gstRate = Number(item.gst_rate);
            const disc = entry.discount;
            const lineSub = Math.max(price * entry.qty - disc, 0);
            const lineTax = round2((lineSub * gstRate) / 100);
            const lineTotal = round2(lineSub + lineTax);

            subtotal += lineSub;
            taxTotal += lineTax;
            discountTotal += disc;
            lineCount += entry.qty;

            apiLines.push({
                inventory_id: item.id,
                qty: entry.qty,
                discount: disc > 0 ? disc : undefined,
            });
            pdfLines.push({
                name: item.name,
                sku: item.sku,
                hsnCode: item.hsn_code,
                qty: entry.qty,
                unit: item.unit,
                unitPrice: price,
                gstRate,
                discount: disc,
                lineTax,
                lineTotal,
            });
        }

        const cgstTotal = round2(taxTotal / 2);
        const sgstTotal = round2(taxTotal - cgstTotal);
        const grandTotal = round2(subtotal + taxTotal);

        return {
            subtotal: round2(subtotal),
            discountTotal: round2(discountTotal),
            cgstTotal,
            sgstTotal,
            grandTotal,
            lineCount,
            apiLines,
            pdfLines,
        };
    }, [items, cart]);

    const handlePlaceBill = async () => {
        if (!selectedRoute || !params.storeId) {
            Alert.alert('Missing Route/Store', 'Please return and pick a store first.');
            return;
        }
        if (summary.apiLines.length === 0) {
            Alert.alert('Empty Bill', 'Add at least one item before placing the bill.');
            return;
        }

        const billNumber = generateBillNumber();
        const syncId = generateClientSyncId('bill');

        const makePdfPayload = (isOfflinePending: boolean): BillPdfPayload => ({
            billNumber,
            billedAt: new Date().toLocaleString(),
            routeCode: selectedRoute.route_code,
            routeName: selectedRoute.name,
            storeName: params.storeName || 'Store',
            storePhone: params.storePhone || null,
            storeGstin: params.storeGstin || null,
            storeAddress: params.storeAddress || null,
            salespersonName: profile?.full_name ?? 'Order Boy',
            subtotal: summary.subtotal,
            discountTotal: summary.discountTotal,
            cgstTotal: summary.cgstTotal,
            sgstTotal: summary.sgstTotal,
            grandTotal: summary.grandTotal,
            isOfflinePending,
            lines: summary.pdfLines,
        });

        const offerPdf = (title: string, message: string, isOfflinePending: boolean) => {
            Alert.alert(title, message, [
                {
                    text: 'Export PDF',
                    onPress: async () => {
                        try {
                            await exportAndShareBillPdf(makePdfPayload(isOfflinePending));
                        } catch (pdfErr) {
                            Alert.alert(
                                'PDF Error',
                                pdfErr instanceof Error ? pdfErr.message : 'Unable to export PDF.'
                            );
                        } finally {
                            router.back();
                        }
                    },
                },
                { text: 'Done', onPress: () => router.back() },
            ]);
        };

        setSubmitting(true);
        try {
            const res = await createBill({
                bill_number: billNumber,
                route_id: selectedRoute.id,
                store_id: params.storeId,
                client_sync_id: syncId,
                items: summary.apiLines,
            });
            setCart({});
            offerPdf(
                'Bill Created',
                `${res.bill_number} confirmed · Total ${formatCurrency(res.grand_total)}`,
                false
            );
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('Cannot Place Bill', err.message);
                return;
            }
            enqueueAction({
                id: syncId,
                type: 'CREATE_BILL',
                createdAt: new Date().toISOString(),
                payload: {
                    bill_number: billNumber,
                    route_id: selectedRoute.id,
                    store_id: params.storeId,
                    items: summary.apiLines,
                },
            });
            setCart({});
            offerPdf(
                'Saved Offline',
                `${billNumber} queued locally (${formatCurrency(summary.grandTotal)}). Upload from Routes when back online.`,
                true
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()} style={styles.backButton}>
                    <Text style={styles.backText}>← Stores</Text>
                </Pressable>
                <View style={styles.topTitleWrap}>
                    <Text style={styles.topTitle} numberOfLines={1}>
                        {params.storeName || 'New Bill'}
                    </Text>
                    <Text style={styles.topSubtitle}>
                        {selectedRoute?.route_code ?? ''} · Live Stock Catalog
                    </Text>
                </View>
            </View>

            <View style={styles.searchWrap}>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search items by name, SKU, or HSN..."
                    placeholderTextColor="#94a3b8"
                    value={search}
                    onChangeText={setSearch}
                />
            </View>

            {error && (
                <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            <FlatList
                data={filteredItems}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={loadInventory}
                        tintColor="#22c55e"
                    />
                }
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator color="#22c55e" style={{ marginTop: 40 }} />
                    ) : (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyTitle}>No Catalog Items</Text>
                            <Text style={styles.emptyText}>
                                Add items to the inventory table in PostgreSQL to start billing.
                            </Text>
                        </View>
                    )
                }
                renderItem={({ item }) => {
                    const entry = cart[item.id];
                    const qty = entry?.qty ?? 0;
                    const outOfStock = item.stock_qty <= 0;
                    const lowStock = !outOfStock && item.stock_qty <= item.reorder_level;

                    return (
                        <View style={[styles.itemCard, qty > 0 && styles.itemCardActive]}>
                            <View style={styles.itemHeader}>
                                <View style={styles.itemInfo}>
                                    <Text style={styles.itemName}>{item.name}</Text>
                                    <Text style={styles.itemMeta}>
                                        {item.sku} · GST {Number(item.gst_rate).toFixed(0)}% ·{' '}
                                        {formatCurrency(item.selling_price)}/{item.unit}
                                    </Text>
                                </View>
                                <View
                                    style={[
                                        styles.stockBadge,
                                        outOfStock
                                            ? styles.stockOut
                                            : lowStock
                                              ? styles.stockLow
                                              : styles.stockOk,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.stockText,
                                            outOfStock
                                                ? styles.stockTextOut
                                                : lowStock
                                                  ? styles.stockTextLow
                                                  : styles.stockTextOk,
                                        ]}
                                    >
                                        {outOfStock ? 'Out' : `Stock: ${item.stock_qty}`}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.controlsRow}>
                                <View style={styles.stepper}>
                                    <Pressable
                                        style={styles.stepBtn}
                                        onPress={() => setQty(item, qty - 1)}
                                        disabled={qty <= 0}
                                    >
                                        <Text style={styles.stepText}>−</Text>
                                    </Pressable>
                                    <Text style={styles.qtyValue}>{qty}</Text>
                                    <Pressable
                                        style={[styles.stepBtn, outOfStock && styles.disabled]}
                                        onPress={() => setQty(item, qty + 1)}
                                        disabled={outOfStock || qty >= item.stock_qty}
                                    >
                                        <Text style={styles.stepText}>+</Text>
                                    </Pressable>
                                </View>

                                {qty > 0 && (
                                    <View style={styles.discountWrap}>
                                        <Text style={styles.discLabel}>Disc ₹</Text>
                                        <TextInput
                                            style={styles.discInput}
                                            keyboardType="decimal-pad"
                                            placeholder="0"
                                            placeholderTextColor="#64748b"
                                            value={entry?.discount ? String(entry.discount) : ''}
                                            onChangeText={(v) => setDiscount(item.id, v)}
                                        />
                                    </View>
                                )}
                            </View>
                        </View>
                    );
                }}
            />

            <View style={styles.footer}>
                <View style={styles.totalsRow}>
                    <Text style={styles.totalMeta}>
                        Sub {formatCurrency(summary.subtotal)} · CGST{' '}
                        {formatCurrency(summary.cgstTotal)} · SGST{' '}
                        {formatCurrency(summary.sgstTotal)}
                    </Text>
                </View>
                <View style={styles.footerActionRow}>
                    <View>
                        <Text style={styles.grandLabel}>
                            Grand Total ({summary.lineCount} pcs)
                        </Text>
                        <Text style={styles.grandValue}>
                            {formatCurrency(summary.grandTotal)}
                        </Text>
                    </View>
                    <Pressable
                        style={[
                            styles.placeButton,
                            (summary.apiLines.length === 0 || submitting) && styles.disabled,
                        ]}
                        onPress={handlePlaceBill}
                        disabled={summary.apiLines.length === 0 || submitting}
                    >
                        {submitting ? (
                            <ActivityIndicator size="small" color="#0f172a" />
                        ) : (
                            <Text style={styles.placeButtonText}>Place Bill</Text>
                        )}
                    </Pressable>
                </View>
            </View>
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
    searchWrap: { paddingHorizontal: 16, paddingBottom: 10 },
    searchInput: {
        backgroundColor: '#1e293b',
        color: '#f8fafc',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#334155',
        fontSize: 14,
    },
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
    listContent: { paddingHorizontal: 16, paddingBottom: 140, gap: 10 },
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
    itemCard: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#334155',
        gap: 10,
    },
    itemCardActive: {
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34, 197, 94, 0.08)',
    },
    itemHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    itemInfo: { flex: 1, gap: 2 },
    itemName: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
    itemMeta: { color: '#94a3b8', fontSize: 12 },
    stockBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
    stockOk: { backgroundColor: 'rgba(34, 197, 94, 0.14)', borderColor: '#22c55e' },
    stockLow: { backgroundColor: 'rgba(245, 158, 11, 0.14)', borderColor: '#f59e0b' },
    stockOut: { backgroundColor: 'rgba(239, 68, 68, 0.14)', borderColor: '#ef4444' },
    stockText: { fontSize: 11, fontWeight: '700' },
    stockTextOk: { color: '#4ade80' },
    stockTextLow: { color: '#fbbf24' },
    stockTextOut: { color: '#fca5a5' },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBtn: {
        width: 34,
        height: 34,
        borderRadius: 8,
        backgroundColor: '#0f172a',
        borderWidth: 1,
        borderColor: '#334155',
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepText: { color: '#f8fafc', fontSize: 18, fontWeight: '700' },
    qtyValue: { color: '#f8fafc', fontSize: 16, fontWeight: '700', minWidth: 26, textAlign: 'center' },
    discountWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    discLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
    discInput: {
        width: 72,
        backgroundColor: '#0f172a',
        color: '#f8fafc',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#334155',
        paddingHorizontal: 10,
        paddingVertical: 6,
        fontSize: 13,
        textAlign: 'right',
    },
    footer: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#1e293b',
        borderTopWidth: 1,
        borderColor: '#334155',
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 22,
        gap: 8,
    },
    totalsRow: { flexDirection: 'row', justifyContent: 'space-between' },
    totalMeta: { color: '#94a3b8', fontSize: 11 },
    footerActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    grandLabel: { color: '#cbd5e1', fontSize: 12 },
    grandValue: { color: '#4ade80', fontSize: 22, fontWeight: '800' },
    placeButton: {
        backgroundColor: '#22c55e',
        borderRadius: 12,
        paddingHorizontal: 24,
        paddingVertical: 14,
        minWidth: 128,
        alignItems: 'center',
    },
    placeButtonText: { color: '#0f172a', fontSize: 15, fontWeight: '700' },
    disabled: { opacity: 0.55 },
});
