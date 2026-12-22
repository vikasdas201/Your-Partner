import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdminTabBar } from '../../components/AdminTabBar';
import { DarkPalette } from '../../constants/enterpriseTheme';
import {
    type AdminInventoryItem,
    createInventoryItem,
    getAdminInventory,
    recordInboundPurchase,
    updateInventoryItem,
} from '../../lib/adminApi';
import { formatCurrency } from '../../lib/partnerApi';

export default function AdminInventoryScreen() {
    const router = useRouter();
    const [items, setItems] = useState<AdminInventoryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [skuModal, setSkuModal] = useState(false);
    const [editing, setEditing] = useState<AdminInventoryItem | null>(null);
    const [sku, setSku] = useState('');
    const [name, setName] = useState('');
    const [unit, setUnit] = useState('unit');
    const [hsn, setHsn] = useState('');
    const [gst, setGst] = useState('18');
    const [cost, setCost] = useState('');
    const [price, setPrice] = useState('');
    const [stock, setStock] = useState('0');
    const [reorder, setReorder] = useState('10');
    const [savingSku, setSavingSku] = useState(false);

    const [purchaseItem, setPurchaseItem] = useState<AdminInventoryItem | null>(null);
    const [invNo, setInvNo] = useState('');
    const [supplier, setSupplier] = useState('');
    const [inQty, setInQty] = useState('');
    const [inCost, setInCost] = useState('');
    const [savingPurchase, setSavingPurchase] = useState(false);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setItems(await getAdminInventory());
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load inventory.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        getAdminInventory()
            .then((data) => {
                if (!active) return;
                setItems(data);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load inventory.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const openCreate = () => {
        setEditing(null);
        setSku('');
        setName('');
        setUnit('unit');
        setHsn('');
        setGst('18');
        setCost('');
        setPrice('');
        setStock('0');
        setReorder('10');
        setSkuModal(true);
    };

    const openEdit = (it: AdminInventoryItem) => {
        setEditing(it);
        setSku(it.sku);
        setName(it.name);
        setUnit(it.unit);
        setHsn(it.hsn_code ?? '');
        setGst(String(it.gst_rate));
        setCost(String(it.cost_price));
        setPrice(String(it.selling_price));
        setStock(String(it.stock_qty));
        setReorder(String(it.reorder_level));
        setSkuModal(true);
    };

    const saveSku = async () => {
        if (!sku.trim() || !name.trim()) {
            Alert.alert('Missing Fields', 'Enter both SKU and item name.');
            return;
        }
        const payload = {
            sku: sku.trim(),
            name: name.trim(),
            unit: unit.trim() || 'unit',
            hsn_code: hsn.trim() || undefined,
            gst_rate: parseFloat(gst) || 0,
            cost_price: parseFloat(cost) || 0,
            selling_price: parseFloat(price) || 0,
            stock_qty: parseInt(stock, 10) || 0,
            reorder_level: parseInt(reorder, 10) || 0,
        };
        setSavingSku(true);
        try {
            if (editing) {
                await updateInventoryItem(editing.id, payload);
            } else {
                await createInventoryItem(payload);
            }
            setSkuModal(false);
            reload();
        } catch (err) {
            Alert.alert('Save Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingSku(false);
        }
    };

    const savePurchase = async () => {
        if (!purchaseItem) return;
        const qty = parseInt(inQty, 10);
        const unitCost = parseFloat(inCost);
        if (!invNo.trim() || !supplier.trim() || !Number.isFinite(qty) || qty <= 0) {
            Alert.alert('Invalid Details', 'Enter invoice number, supplier, and positive qty.');
            return;
        }
        setSavingPurchase(true);
        try {
            const res = await recordInboundPurchase({
                invoice_number: invNo.trim(),
                supplier_name: supplier.trim(),
                items: [
                    {
                        inventory_id: purchaseItem.id,
                        qty,
                        unit_cost: Number.isFinite(unitCost) && unitCost >= 0 ? unitCost : 0,
                    },
                ],
            });
            setPurchaseItem(null);
            setInvNo('');
            setSupplier('');
            setInQty('');
            Alert.alert(
                'Stock Updated',
                `Invoice ${res.invoice_number} logged (+${qty} ${purchaseItem.unit}).`
            );
            reload();
        } catch (err) {
            Alert.alert('Inbound Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingPurchase(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <View style={styles.topBar}>
                <View>
                    <Pressable onPress={() => router.back()}>
                        <Text style={styles.backText}>← Overview</Text>
                    </Pressable>
                    <Text style={styles.title}>Inventory ({items.length})</Text>
                </View>
                <Pressable style={styles.addBtn} onPress={openCreate}>
                    <Text style={styles.addBtnText}>+ SKU</Text>
                </Pressable>
            </View>

            {error && (
                <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            <FlatList
                data={items}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.list}
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={reload}
                        tintColor={DarkPalette.primary}
                    />
                }
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator
                            color={DarkPalette.primary}
                            style={{ marginTop: 40 }}
                        />
                    ) : (
                        <Text style={styles.emptyText}>No inventory items yet.</Text>
                    )
                }
                renderItem={({ item }) => {
                    const out = item.stock_qty <= 0;
                    const low = !out && item.stock_qty <= item.reorder_level;
                    return (
                        <View style={styles.card}>
                            <View style={styles.rowBetween}>
                                <View style={styles.info}>
                                    <Text style={styles.name}>{item.name}</Text>
                                    <Text style={styles.meta}>
                                        {item.sku} · Cost {formatCurrency(item.cost_price)} · Sell{' '}
                                        {formatCurrency(item.selling_price)} · GST{' '}
                                        {Number(item.gst_rate).toFixed(0)}%
                                    </Text>
                                </View>
                                <Text
                                    style={[
                                        styles.qty,
                                        out
                                            ? styles.outText
                                            : low
                                              ? styles.lowText
                                              : styles.okText,
                                    ]}
                                >
                                    {item.stock_qty}
                                </Text>
                            </View>
                            <View style={styles.actions}>
                                <Pressable
                                    style={styles.secondaryBtn}
                                    onPress={() => openEdit(item)}
                                >
                                    <Text style={styles.secondaryText}>Edit</Text>
                                </Pressable>
                                <Pressable
                                    style={styles.primaryBtn}
                                    onPress={() => {
                                        setPurchaseItem(item);
                                        setInCost(String(item.cost_price));
                                        setInQty('');
                                    }}
                                >
                                    <Text style={styles.primaryText}>+ Inbound</Text>
                                </Pressable>
                            </View>
                        </View>
                    );
                }}
            />

            {/* SKU Create/Edit Modal */}
            <Modal visible={skuModal} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.overlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.modalCard}>
                        <ScrollView contentContainerStyle={{ gap: 8 }}>
                            <Text style={styles.modalTitle}>
                                {editing ? 'Edit SKU' : 'Add New SKU'}
                            </Text>
                            <TextInput style={styles.input} placeholder="SKU (e.g. SKU-105)" placeholderTextColor={DarkPalette.textFaint} value={sku} onChangeText={setSku} autoCapitalize="characters" />
                            <TextInput style={styles.input} placeholder="Item Name" placeholderTextColor={DarkPalette.textFaint} value={name} onChangeText={setName} />
                            <View style={styles.actions}>
                                <TextInput style={[styles.input, styles.half]} placeholder="Unit" placeholderTextColor={DarkPalette.textFaint} value={unit} onChangeText={setUnit} />
                                <TextInput style={[styles.input, styles.half]} placeholder="HSN" placeholderTextColor={DarkPalette.textFaint} value={hsn} onChangeText={setHsn} />
                            </View>
                            <View style={styles.actions}>
                                <TextInput style={[styles.input, styles.half]} placeholder="Cost ₹" placeholderTextColor={DarkPalette.textFaint} keyboardType="decimal-pad" value={cost} onChangeText={setCost} />
                                <TextInput style={[styles.input, styles.half]} placeholder="Sell ₹" placeholderTextColor={DarkPalette.textFaint} keyboardType="decimal-pad" value={price} onChangeText={setPrice} />
                            </View>
                            <View style={styles.actions}>
                                <TextInput style={[styles.input, styles.third]} placeholder="GST %" placeholderTextColor={DarkPalette.textFaint} keyboardType="decimal-pad" value={gst} onChangeText={setGst} />
                                <TextInput style={[styles.input, styles.third]} placeholder="Stock" placeholderTextColor={DarkPalette.textFaint} keyboardType="number-pad" value={stock} onChangeText={setStock} />
                                <TextInput style={[styles.input, styles.third]} placeholder="Reorder" placeholderTextColor={DarkPalette.textFaint} keyboardType="number-pad" value={reorder} onChangeText={setReorder} />
                            </View>
                            <View style={[styles.actions, { marginTop: 8 }]}>
                                <Pressable style={styles.secondaryBtn} onPress={() => setSkuModal(false)}>
                                    <Text style={styles.secondaryText}>Cancel</Text>
                                </Pressable>
                                <Pressable style={styles.primaryBtn} onPress={saveSku} disabled={savingSku}>
                                    {savingSku ? <ActivityIndicator size="small" color="#052e16" /> : <Text style={styles.primaryText}>Save</Text>}
                                </Pressable>
                            </View>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Inbound Purchase Modal */}
            <Modal visible={Boolean(purchaseItem)} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.overlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Inbound Stock</Text>
                        <Text style={styles.meta}>{purchaseItem?.name}</Text>
                        <TextInput style={styles.input} placeholder="Supplier Invoice #" placeholderTextColor={DarkPalette.textFaint} value={invNo} onChangeText={setInvNo} />
                        <TextInput style={styles.input} placeholder="Supplier Name" placeholderTextColor={DarkPalette.textFaint} value={supplier} onChangeText={setSupplier} />
                        <View style={styles.actions}>
                            <TextInput style={[styles.input, styles.half]} placeholder="Qty Received" placeholderTextColor={DarkPalette.textFaint} keyboardType="number-pad" value={inQty} onChangeText={setInQty} />
                            <TextInput style={[styles.input, styles.half]} placeholder="Unit Cost ₹" placeholderTextColor={DarkPalette.textFaint} keyboardType="decimal-pad" value={inCost} onChangeText={setInCost} />
                        </View>
                        <View style={[styles.actions, { marginTop: 6 }]}>
                            <Pressable style={styles.secondaryBtn} onPress={() => setPurchaseItem(null)}>
                                <Text style={styles.secondaryText}>Cancel</Text>
                            </Pressable>
                            <Pressable style={styles.primaryBtn} onPress={savePurchase} disabled={savingPurchase}>
                                {savingPurchase ? <ActivityIndicator size="small" color="#052e16" /> : <Text style={styles.primaryText}>Add Stock</Text>}
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
            <AdminTabBar active="inventory" />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backText: { color: DarkPalette.primaryText, fontSize: 12, fontWeight: '600' },
    title: { color: DarkPalette.text, fontSize: 21, fontWeight: '700' },
    addBtn: {
        backgroundColor: DarkPalette.primary,
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 9,
    },
    addBtnText: { color: '#052e16', fontSize: 13, fontWeight: '700' },
    errorBox: {
        marginHorizontal: 16,
        marginBottom: 10,
        backgroundColor: DarkPalette.dangerSoft,
        borderColor: DarkPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    errorText: { color: DarkPalette.dangerText, fontSize: 12 },
    list: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
    emptyText: { color: DarkPalette.textMuted, fontSize: 13, textAlign: 'center', marginTop: 30 },
    card: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 10,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    info: { flex: 1, gap: 2 },
    name: { color: DarkPalette.text, fontSize: 14, fontWeight: '700' },
    meta: { color: DarkPalette.textMuted, fontSize: 11, fontVariant: ['tabular-nums'] },
    qty: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
    okText: { color: DarkPalette.primaryText },
    lowText: { color: DarkPalette.warningText },
    outText: { color: DarkPalette.dangerText },
    actions: { flexDirection: 'row', gap: 8 },
    half: { flex: 1 },
    third: { flex: 1 },
    primaryBtn: {
        flex: 1,
        backgroundColor: DarkPalette.primary,
        borderRadius: 9,
        paddingVertical: 10,
        alignItems: 'center',
    },
    primaryText: { color: '#052e16', fontSize: 13, fontWeight: '700' },
    secondaryBtn: {
        flex: 1,
        backgroundColor: DarkPalette.surfaceMuted,
        borderRadius: 9,
        paddingVertical: 10,
        alignItems: 'center',
    },
    secondaryText: { color: DarkPalette.text, fontSize: 13, fontWeight: '600' },
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(2, 6, 23, 0.78)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: DarkPalette.surface,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        padding: 20,
        gap: 10,
        maxHeight: '85%',
        borderTopWidth: 1,
        borderColor: DarkPalette.border,
    },
    modalTitle: { color: DarkPalette.text, fontSize: 18, fontWeight: '700' },
    input: {
        backgroundColor: DarkPalette.bg,
        color: DarkPalette.text,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
    },
});
