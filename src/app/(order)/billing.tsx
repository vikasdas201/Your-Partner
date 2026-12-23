import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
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
import { BarcodeScannerModal } from '../../components/BarcodeScannerModal';
import {
    cardElevation,
    LightPalette,
    sheetElevation,
} from '../../constants/enterpriseTheme';
import { ApiError } from '../../lib/api';
import { type BillPdfPayload, exportAndShareBillPdf } from '../../lib/billPdf';
import {
    createBill,
    fetchInventory,
    fetchLastOrder,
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
    const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
    const [scannerOpen, setScannerOpen] = useState(false);
    const [repeating, setRepeating] = useState(false);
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

    const categories = useMemo(() => {
        const set = new Set<string>();
        items.forEach((it) => {
            if (it.category) set.add(it.category);
            else if (it.brand) set.add(it.brand);
        });
        return ['ALL', ...Array.from(set).sort()];
    }, [items]);

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((i) => {
            const catMatch =
                selectedCategory === 'ALL' ||
                i.category === selectedCategory ||
                i.brand === selectedCategory;
            if (!catMatch) return false;
            if (!q) return true;
            return (
                i.name.toLowerCase().includes(q) ||
                i.sku.toLowerCase().includes(q) ||
                (i.hsn_code ?? '').toLowerCase().includes(q) ||
                (i.barcode ?? '').toLowerCase().includes(q) ||
                (i.brand ?? '').toLowerCase().includes(q)
            );
        });
    }, [items, search, selectedCategory]);

    const handleRepeatLastOrder = async () => {
        if (!params.storeId) return;
        setRepeating(true);
        try {
            const last = await fetchLastOrder(params.storeId);
            if (!last.items || last.items.length === 0) {
                Alert.alert('No Previous Order', 'No past order found for this store yet.');
                return;
            }
            const nextCart: Record<string, CartEntry> = {};
            let added = 0;
            for (const line of last.items) {
                const inv = items.find((i) => i.id === line.inventory_id);
                if (!inv || inv.stock_qty <= 0) continue;
                nextCart[inv.id] = {
                    qty: Math.min(line.qty, inv.stock_qty),
                    discount: 0,
                };
                added++;
            }
            setCart(nextCart);
            Alert.alert(
                'Order Loaded',
                `Loaded ${added} item(s) from ${last.bill_number ?? 'last order'} (capped at live stock).`
            );
        } catch (err) {
            Alert.alert('Repeat Failed', err instanceof Error ? err.message : 'Unable to load last order.');
        } finally {
            setRepeating(false);
        }
    };

    const handleBarcodeScanned = (code: string) => {
        const match = items.find(
            (i) =>
                (i.barcode && i.barcode.toLowerCase() === code.toLowerCase()) ||
                i.sku.toLowerCase() === code.toLowerCase()
        );
        if (!match) {
            Alert.alert('Item Not Found', `No product matched barcode/SKU "${code}".`);
            return;
        }
        if (match.stock_qty <= 0) {
            Alert.alert('Out of Stock', `${match.name} is currently out of stock.`);
            return;
        }
        const currentQty = cart[match.id]?.qty ?? 0;
        setQty(match, currentQty + 1);
        Alert.alert('Added', `${match.name} × ${Math.min(currentQty + 1, match.stock_qty)}`);
    };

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
                    text: 'Share PDF',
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
                'Invoice Confirmed',
                `${res.bill_number} · Total ${formatCurrency(res.grand_total)}`,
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
                `${billNumber} queued locally (${formatCurrency(summary.grandTotal)}). Sync from Routes when online.`,
                true
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="dark" />
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()}>
                    <Text style={styles.backText}>← Stores</Text>
                </Pressable>
                <Text style={styles.topTitle} numberOfLines={1}>
                    {params.storeName || 'New Bill'}
                </Text>
                <Text style={styles.topMeta}>
                    {params.storeGstin ? `GSTIN ${params.storeGstin}` : `${selectedRoute?.route_code ?? ''} · Live Stock Catalog`}
                </Text>
            </View>

            <View style={[styles.searchWrap, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
                <TextInput
                    style={[styles.searchInput, { flex: 1 }]}
                    placeholder="Search name, SKU, HSN, brand, barcode"
                    placeholderTextColor={LightPalette.textFaint}
                    value={search}
                    onChangeText={setSearch}
                />
                <Pressable
                    onPress={() => setScannerOpen(true)}
                    style={{
                        backgroundColor: LightPalette.ink,
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        borderRadius: 12,
                    }}
                >
                    <Text style={{ color: '#10b981', fontWeight: '800', fontSize: 12 }}>SCAN</Text>
                </Pressable>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16, paddingBottom: 8 }}>
                <Pressable
                    onPress={handleRepeatLastOrder}
                    disabled={repeating}
                    style={{
                        backgroundColor: '#ecfdf5',
                        borderWidth: 1,
                        borderColor: '#6ee7b7',
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                    }}
                >
                    <Text style={{ color: '#047857', fontSize: 11, fontWeight: '700' }}>
                        {repeating ? 'Loading...' : '↺ Repeat Last Order'}
                    </Text>
                </Pressable>
                {categories.length > 1
                    ? categories.slice(0, 6).map((cat) => {
                          const active = selectedCategory === cat;
                          return (
                              <Pressable
                                  key={cat}
                                  onPress={() => setSelectedCategory(cat)}
                                  style={{
                                      backgroundColor: active ? LightPalette.ink : '#f1f5f9',
                                      paddingHorizontal: 10,
                                      paddingVertical: 5,
                                      borderRadius: 999,
                                  }}
                              >
                                  <Text
                                      style={{
                                          color: active ? '#ffffff' : LightPalette.textMuted,
                                          fontSize: 11,
                                          fontWeight: '700',
                                      }}
                                  >
                                      {cat}
                                  </Text>
                              </Pressable>
                          );
                      })
                    : null}
            </View>

            <BarcodeScannerModal
                visible={scannerOpen}
                onScanned={handleBarcodeScanned}
                onClose={() => setScannerOpen(false)}
            />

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
                            <Text style={styles.emptyTitle}>No Catalog Items</Text>
                            <Text style={styles.emptyText}>
                                No products are available in your catalog yet.
                            </Text>
                        </View>
                    )
                }
                renderItem={({ item }) => {
                    const entry = cart[item.id];
                    const qty = entry?.qty ?? 0;
                    const outOfStock = item.stock_qty <= 0;
                    const lowStock = !outOfStock && item.stock_qty <= item.reorder_level;
                    const lineTotal =
                        qty > 0
                            ? round2(
                                  Math.max(Number(item.selling_price) * qty - (entry?.discount ?? 0), 0) *
                                      (1 + Number(item.gst_rate) / 100)
                              )
                            : 0;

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
                                        {outOfStock
                                            ? 'Out'
                                            : lowStock
                                              ? `${item.stock_qty} left`
                                              : `${item.stock_qty} in stock`}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.controlsRow}>
                                <View style={styles.stepper}>
                                    <Pressable
                                        style={[styles.stepBtnMinus, qty <= 0 && styles.disabled]}
                                        onPress={() => setQty(item, qty - 1)}
                                        disabled={qty <= 0}
                                    >
                                        <Text style={styles.stepMinusText}>−</Text>
                                    </Pressable>
                                    <Text style={styles.qtyValue}>{qty}</Text>
                                    <Pressable
                                        style={[
                                            styles.stepBtnPlus,
                                            (outOfStock || qty >= item.stock_qty) &&
                                                styles.disabled,
                                        ]}
                                        onPress={() => setQty(item, qty + 1)}
                                        disabled={outOfStock || qty >= item.stock_qty}
                                    >
                                        <Text style={styles.stepPlusText}>+</Text>
                                    </Pressable>
                                </View>

                                {qty > 0 ? (
                                    <View style={styles.rightCluster}>
                                        <View style={styles.discountWrap}>
                                            <Text style={styles.discLabel}>Disc</Text>
                                            <TextInput
                                                style={styles.discInput}
                                                keyboardType="decimal-pad"
                                                placeholder="₹0"
                                                placeholderTextColor={LightPalette.textFaint}
                                                value={
                                                    entry?.discount ? String(entry.discount) : ''
                                                }
                                                onChangeText={(v) => setDiscount(item.id, v)}
                                            />
                                        </View>
                                        <Text style={styles.lineTotalText}>
                                            {formatCurrency(lineTotal)}
                                        </Text>
                                    </View>
                                ) : (
                                    <Text style={styles.tapHint}>—</Text>
                                )}
                            </View>
                        </View>
                    );
                }}
            />

            <View style={styles.footer}>
                <View style={styles.totalsRow}>
                    <Text style={styles.totalMeta}>
                        Sub {formatCurrency(summary.subtotal)}
                    </Text>
                    <Text style={styles.totalMeta}>
                        Tax {formatCurrency(summary.cgstTotal + summary.sgstTotal)}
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
                            <ActivityIndicator size="small" color="#ffffff" />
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
    safeArea: { flex: 1, backgroundColor: LightPalette.bg },
    topBar: {
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 10,
        gap: 2,
    },
    backText: { color: LightPalette.primaryText, fontSize: 12, fontWeight: '600' },
    topTitle: { color: LightPalette.text, fontSize: 19, fontWeight: '700' },
    topMeta: {
        color: LightPalette.textMuted,
        fontSize: 12,
        fontVariant: ['tabular-nums'],
    },
    searchWrap: { paddingHorizontal: 16, paddingBottom: 10 },
    searchInput: {
        backgroundColor: LightPalette.surface,
        color: LightPalette.text,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: LightPalette.border,
        fontSize: 14,
    },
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
    listContent: { paddingHorizontal: 16, paddingBottom: 140, gap: 10 },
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
    itemCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 10,
        ...cardElevation,
    },
    itemCardActive: {
        borderColor: LightPalette.primary,
    },
    itemHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    itemInfo: { flex: 1, gap: 2 },
    itemName: { color: LightPalette.text, fontSize: 14, fontWeight: '700' },
    itemMeta: {
        color: LightPalette.textMuted,
        fontSize: 12,
        fontVariant: ['tabular-nums'],
    },
    stockBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, borderWidth: 1 },
    stockOk: {
        backgroundColor: LightPalette.primarySoft,
        borderColor: LightPalette.primaryBorder,
    },
    stockLow: {
        backgroundColor: LightPalette.warningSoft,
        borderColor: LightPalette.warningBorder,
    },
    stockOut: {
        backgroundColor: LightPalette.dangerSoft,
        borderColor: LightPalette.dangerBorder,
    },
    stockText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
    stockTextOk: { color: LightPalette.primaryText },
    stockTextLow: { color: LightPalette.warningText },
    stockTextOut: { color: LightPalette.dangerText },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBtnMinus: {
        width: 32,
        height: 32,
        borderRadius: 9,
        backgroundColor: LightPalette.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepMinusText: { color: LightPalette.text, fontSize: 18, fontWeight: '700' },
    stepBtnPlus: {
        width: 32,
        height: 32,
        borderRadius: 9,
        backgroundColor: LightPalette.ink,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepPlusText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
    qtyValue: {
        color: LightPalette.text,
        fontSize: 14,
        fontWeight: '700',
        minWidth: 24,
        textAlign: 'center',
        fontVariant: ['tabular-nums'],
    },
    rightCluster: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    discountWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    discLabel: { color: LightPalette.textMuted, fontSize: 11, fontWeight: '600' },
    discInput: {
        width: 58,
        backgroundColor: LightPalette.bg,
        color: LightPalette.text,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: LightPalette.border,
        paddingHorizontal: 8,
        paddingVertical: 5,
        fontSize: 12,
        textAlign: 'right',
        fontVariant: ['tabular-nums'],
    },
    lineTotalText: {
        color: LightPalette.text,
        fontSize: 13,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    tapHint: { color: LightPalette.textFaint, fontSize: 14, fontWeight: '600' },
    footer: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: LightPalette.surface,
        borderTopWidth: 1,
        borderColor: LightPalette.border,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 24,
        gap: 8,
        ...sheetElevation,
    },
    totalsRow: { flexDirection: 'row', justifyContent: 'space-between' },
    totalMeta: {
        color: LightPalette.textMuted,
        fontSize: 12,
        fontVariant: ['tabular-nums'],
    },
    footerActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    grandLabel: { color: LightPalette.textMuted, fontSize: 11, fontWeight: '500' },
    grandValue: {
        color: LightPalette.text,
        fontSize: 21,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
    placeButton: {
        backgroundColor: LightPalette.primary,
        borderRadius: 12,
        paddingHorizontal: 26,
        paddingVertical: 14,
        minWidth: 130,
        alignItems: 'center',
    },
    placeButtonText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
    disabled: { opacity: 0.45 },
});
