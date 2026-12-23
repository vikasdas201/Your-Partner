import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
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
import { BarcodeScannerModal } from '../../components/BarcodeScannerModal';
import { DarkPalette } from '../../constants/enterpriseTheme';
import { useT } from '../../i18n';
import {
    type AdminInventoryItem,
    type ReorderItem,
    type StockTransaction,
    createInventoryItem,
    getAdminInventory,
    getReorderItems,
    getStockTransactions,
    parsePurchaseOcr,
    recordInboundPurchase,
    updateInventoryItem,
} from '../../lib/adminApi';
import { formatCurrency } from '../../lib/partnerApi';

interface EditableOcrLine {
    inventory_id: string;
    sku: string;
    name: string;
    qty: string;
    unit_cost: string;
}

export default function AdminInventoryScreen() {
    const router = useRouter();
    const t = useT();
    const [tab, setTab] = useState<'catalog' | 'reorder'>('catalog');
    const [items, setItems] = useState<AdminInventoryItem[]>([]);
    const [reorderItems, setReorderItems] = useState<ReorderItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // SKU Create/Edit Modal
    const [skuModal, setSkuModal] = useState(false);
    const [editing, setEditing] = useState<AdminInventoryItem | null>(null);
    const [sku, setSku] = useState('');
    const [name, setName] = useState('');
    const [unit, setUnit] = useState('unit');
    const [hsn, setHsn] = useState('');
    const [category, setCategory] = useState('');
    const [brand, setBrand] = useState('');
    const [barcode, setBarcode] = useState('');
    const [gst, setGst] = useState('18');
    const [cost, setCost] = useState('');
    const [price, setPrice] = useState('');
    const [stock, setStock] = useState('0');
    const [reorder, setReorder] = useState('10');
    const [savingSku, setSavingSku] = useState(false);
    const [scannerOpen, setScannerOpen] = useState(false);

    // Single-SKU Inbound Purchase Modal
    const [purchaseItem, setPurchaseItem] = useState<AdminInventoryItem | null>(null);
    const [invNo, setInvNo] = useState('');
    const [supplier, setSupplier] = useState('');
    const [inQty, setInQty] = useState('');
    const [inCost, setInCost] = useState('');
    const [savingPurchase, setSavingPurchase] = useState(false);

    // Stock Movement Audit Log Modal
    const [historyItem, setHistoryItem] = useState<AdminInventoryItem | null>(null);
    const [txns, setTxns] = useState<StockTransaction[]>([]);
    const [loadingTxns, setLoadingTxns] = useState(false);

    // Supplier Invoice Photo & OCR Modal
    const [ocrModal, setOcrModal] = useState(false);
    const [ocrPhotoUri, setOcrPhotoUri] = useState<string | null>(null);
    const [ocrImageBase64, setOcrImageBase64] = useState<string | null>(null);
    const [ocrRawText, setOcrRawText] = useState('');
    const [ocrInvNo, setOcrInvNo] = useState('');
    const [ocrSupplier, setOcrSupplier] = useState('');
    const [ocrLines, setOcrLines] = useState<EditableOcrLine[]>([]);
    const [parsingOcr, setParsingOcr] = useState(false);
    const [savingOcr, setSavingOcr] = useState(false);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [inv, low] = await Promise.all([getAdminInventory(), getReorderItems()]);
            setItems(inv);
            setReorderItems(low);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load inventory.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        Promise.all([getAdminInventory(), getReorderItems()])
            .then(([inv, low]) => {
                if (!active) return;
                setItems(inv);
                setReorderItems(low);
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
        setCategory('');
        setBrand('');
        setBarcode('');
        setGst('18');
        setCost('');
        setPrice('');
        setStock('0');
        setReorder('10');
        setSkuModal(true);
    };

    const openEdit = (item: AdminInventoryItem) => {
        setEditing(item);
        setSku(item.sku);
        setName(item.name);
        setUnit(item.unit);
        setHsn(item.hsn_code ?? '');
        setCategory(item.category ?? '');
        setBrand(item.brand ?? '');
        setBarcode(item.barcode ?? '');
        setGst(String(item.gst_rate));
        setCost(String(item.cost_price));
        setPrice(String(item.selling_price));
        setStock(String(item.stock_qty));
        setReorder(String(item.reorder_level));
        setSkuModal(true);
    };

    const openHistory = async (item: AdminInventoryItem) => {
        setHistoryItem(item);
        setLoadingTxns(true);
        setTxns([]);
        try {
            setTxns(await getStockTransactions(item.id));
        } catch (err) {
            Alert.alert('History Error', err instanceof Error ? err.message : 'Unable to load log.');
        } finally {
            setLoadingTxns(false);
        }
    };

    const handleSaveSku = async () => {
        if (!sku.trim() || !name.trim()) {
            Alert.alert('Missing Details', 'SKU and Product Name are required.');
            return;
        }
        setSavingSku(true);
        try {
            const payload = {
                sku: sku.trim().toUpperCase(),
                name: name.trim(),
                unit: unit.trim() || 'unit',
                hsn_code: hsn.trim() || undefined,
                category: category.trim() || undefined,
                brand: brand.trim() || undefined,
                barcode: barcode.trim() || undefined,
                gst_rate: Number(gst) || 0,
                cost_price: Number(cost) || 0,
                selling_price: Number(price) || 0,
                stock_qty: Math.max(0, parseInt(stock, 10) || 0),
                reorder_level: Math.max(0, parseInt(reorder, 10) || 0),
            };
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

    const handleSavePurchase = async () => {
        if (!purchaseItem) return;
        const qty = parseInt(inQty, 10);
        const unitCost = Number(inCost);
        if (!invNo.trim() || !supplier.trim() || !qty || qty <= 0) {
            Alert.alert('Invalid Purchase', 'Enter invoice #, supplier, and positive quantity.');
            return;
        }
        setSavingPurchase(true);
        try {
            await recordInboundPurchase({
                invoice_number: invNo.trim(),
                supplier_name: supplier.trim(),
                items: [{ inventory_id: purchaseItem.id, qty, unit_cost: unitCost || purchaseItem.cost_price }],
            });
            setPurchaseItem(null);
            setInvNo('');
            setSupplier('');
            setInQty('');
            setInCost('');
            reload();
            Alert.alert('Stock Updated', 'Inbound purchase recorded.');
        } catch (err) {
            Alert.alert('Purchase Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingPurchase(false);
        }
    };

    const pickInvoiceImage = async (fromCamera: boolean) => {
        const perm = fromCamera
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert('Permission Needed', 'Allow access to capture or select an invoice image.');
            return;
        }
        const res = fromCamera
            ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.45 })
            : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.45 });
        if (!res.canceled && res.assets[0]) {
            setOcrPhotoUri(res.assets[0].uri);
            setOcrImageBase64(res.assets[0].base64 ?? null);
        }
    };

    const handleParseOcr = async () => {
        if (!ocrRawText.trim() && !ocrImageBase64) {
            Alert.alert('Provide Input', 'Take/choose an invoice photo or paste invoice text first.');
            return;
        }
        setParsingOcr(true);
        try {
            const parsed = await parsePurchaseOcr({
                raw_text: ocrRawText.trim() || undefined,
                image_base64: ocrImageBase64 ?? undefined,
            });
            if (parsed.invoice_number) setOcrInvNo(parsed.invoice_number);
            if (parsed.supplier_name) setOcrSupplier(parsed.supplier_name);
            if (parsed.raw_text) setOcrRawText(parsed.raw_text);
            const matched: EditableOcrLine[] = parsed.items
                .filter((it) => Boolean(it.matched_inventory_id))
                .map((it) => ({
                    inventory_id: it.matched_inventory_id!,
                    sku: it.matched_sku ?? '',
                    name: it.matched_name ?? '',
                    qty: String(it.qty),
                    unit_cost: String(it.unit_cost),
                }));
            setOcrLines(matched);
            if (parsed.source === 'manual_required') {
                Alert.alert(
                    'Photo Attached',
                    'Server OCR key is not configured. Paste invoice text to auto-match SKUs, or add lines below.'
                );
            } else {
                Alert.alert('Parsed', `Matched ${matched.length} catalog item(s). Review before saving.`);
            }
        } catch (err) {
            Alert.alert('OCR Parse Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setParsingOcr(false);
        }
    };

    const handleSaveOcrPurchase = async () => {
        if (!ocrInvNo.trim() || !ocrSupplier.trim() || ocrLines.length === 0) {
            Alert.alert('Missing Details', 'Enter invoice #, supplier, and at least one matched item.');
            return;
        }
        setSavingOcr(true);
        try {
            const res = await recordInboundPurchase({
                invoice_number: ocrInvNo.trim(),
                supplier_name: ocrSupplier.trim(),
                ocr_image_path: ocrPhotoUri ?? undefined,
                ocr_raw_text: ocrRawText.trim() || undefined,
                items: ocrLines.map((l) => ({
                    inventory_id: l.inventory_id,
                    qty: Math.max(1, parseInt(l.qty, 10) || 1),
                    unit_cost: Number(l.unit_cost) || 0,
                })),
            });
            setOcrModal(false);
            setOcrLines([]);
            setOcrPhotoUri(null);
            setOcrImageBase64(null);
            setOcrRawText('');
            setOcrInvNo('');
            setOcrSupplier('');
            reload();
            Alert.alert(
                'Invoice Saved',
                `Added ${res.lines_added} item(s) · Total ${formatCurrency(res.grand_total)}`
            );
        } catch (err) {
            Alert.alert('Save Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingOcr(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <View style={styles.topBar}>
                <View>
                    <Pressable onPress={() => router.back()}>
                        <Text style={styles.backText}>← {t('overview')}</Text>
                    </Pressable>
                    <Text style={styles.title}>Warehouse Stock</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable
                        style={styles.ocrBtn}
                        onPress={() => setOcrModal(true)}
                    >
                        <Text style={styles.ocrBtnText}>OCR Bill</Text>
                    </Pressable>
                    <Pressable style={styles.addBtn} onPress={openCreate}>
                        <Text style={styles.addBtnText}>+ SKU</Text>
                    </Pressable>
                </View>
            </View>

            <View style={styles.segment}>
                <Pressable
                    style={[styles.segBtn, tab === 'catalog' && styles.segActive]}
                    onPress={() => setTab('catalog')}
                >
                    <Text style={[styles.segText, tab === 'catalog' && styles.segTextActive]}>
                        Catalog ({items.length})
                    </Text>
                </Pressable>
                <Pressable
                    style={[styles.segBtn, tab === 'reorder' && styles.segActive]}
                    onPress={() => setTab('reorder')}
                >
                    <Text style={[styles.segText, tab === 'reorder' && styles.segTextActive]}>
                        {t('reorderList')} ({reorderItems.length})
                    </Text>
                </Pressable>
            </View>

            {error ? (
                <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            ) : null}

            {tab === 'catalog' ? (
                <FlatList
                    data={items}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={loading} onRefresh={reload} tintColor={DarkPalette.primary} />
                    }
                    renderItem={({ item }) => {
                        const low = item.stock_qty <= item.reorder_level;
                        return (
                            <View style={styles.card}>
                                <View style={styles.rowBetween}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.name}>{item.name}</Text>
                                        <Text style={styles.meta}>
                                            {item.sku}
                                            {item.brand ? ` · ${item.brand}` : ''}
                                            {item.category ? ` · ${item.category}` : ''} · GST{' '}
                                            {Number(item.gst_rate).toFixed(0)}%
                                        </Text>
                                    </View>
                                    <Text style={[styles.stockVal, low && { color: '#fbbf24' }]}>
                                        {item.stock_qty} {item.unit}
                                    </Text>
                                </View>
                                <Text style={styles.meta}>
                                    Cost {formatCurrency(item.cost_price)} · Sell{' '}
                                    {formatCurrency(item.selling_price)}
                                    {item.barcode ? ` · BC ${item.barcode}` : ''}
                                </Text>
                                <View style={styles.actionsRow}>
                                    <Pressable style={styles.chipBtn} onPress={() => openEdit(item)}>
                                        <Text style={styles.chipText}>Edit</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.chipBtn, styles.chipAccent]}
                                        onPress={() => {
                                            setPurchaseItem(item);
                                            setInCost(String(item.cost_price));
                                        }}
                                    >
                                        <Text style={[styles.chipText, { color: DarkPalette.primary }]}>
                                            + Purchase
                                        </Text>
                                    </Pressable>
                                    <Pressable style={styles.chipBtn} onPress={() => openHistory(item)}>
                                        <Text style={styles.chipText}>{t('stockHistory')}</Text>
                                    </Pressable>
                                </View>
                            </View>
                        );
                    }}
                />
            ) : (
                <FlatList
                    data={reorderItems}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={loading} onRefresh={reload} tintColor={DarkPalette.primary} />
                    }
                    ListEmptyComponent={
                        <Text style={styles.empty}>All SKUs are above reorder level.</Text>
                    }
                    renderItem={({ item }) => (
                        <View style={styles.card}>
                            <View style={styles.rowBetween}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.name}>{item.name}</Text>
                                    <Text style={styles.meta}>
                                        {item.sku} · On hand {item.stock_qty} / Reorder {item.reorder_level}
                                    </Text>
                                </View>
                                <Text style={{ color: '#fbbf24', fontWeight: '800', fontSize: 13 }}>
                                    Order {item.suggested_qty}
                                </Text>
                            </View>
                            <View style={styles.rowBetween}>
                                <Text style={styles.meta}>
                                    Est. cost: {formatCurrency(item.estimated_cost)}
                                </Text>
                                <Pressable
                                    style={[styles.chipBtn, styles.chipAccent]}
                                    onPress={() => {
                                        const match = items.find((i) => i.id === item.id);
                                        if (match) {
                                            setPurchaseItem(match);
                                            setInQty(String(item.suggested_qty));
                                            setInCost(String(item.cost_price));
                                        }
                                    }}
                                >
                                    <Text style={[styles.chipText, { color: DarkPalette.primary }]}>
                                        Restock Now
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    )}
                />
            )}

            <AdminTabBar active="inventory" />

            {/* SKU Create/Edit Modal */}
            <Modal visible={skuModal} transparent animationType="slide" onRequestClose={() => setSkuModal(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <ScrollView contentContainerStyle={styles.modalCard}>
                        <Text style={styles.modalTitle}>{editing ? 'Edit SKU' : 'New SKU'}</Text>
                        <TextInput style={styles.input} value={sku} onChangeText={setSku} placeholder="SKU *" placeholderTextColor="#64748b" />
                        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Product Name *" placeholderTextColor="#64748b" />
                        <View style={styles.twoCol}>
                            <TextInput style={[styles.input, { flex: 1 }]} value={category} onChangeText={setCategory} placeholder="Category" placeholderTextColor="#64748b" />
                            <TextInput style={[styles.input, { flex: 1 }]} value={brand} onChangeText={setBrand} placeholder="Brand" placeholderTextColor="#64748b" />
                        </View>
                        <View style={[styles.twoCol, { alignItems: 'center' }]}>
                            <TextInput style={[styles.input, { flex: 1 }]} value={barcode} onChangeText={setBarcode} placeholder="Barcode" placeholderTextColor="#64748b" />
                            <Pressable style={styles.ocrBtn} onPress={() => setScannerOpen(true)}>
                                <Text style={styles.ocrBtnText}>Scan</Text>
                            </Pressable>
                        </View>
                        <View style={styles.twoCol}>
                            <TextInput style={[styles.input, { flex: 1 }]} value={unit} onChangeText={setUnit} placeholder="Unit" placeholderTextColor="#64748b" />
                            <TextInput style={[styles.input, { flex: 1 }]} value={hsn} onChangeText={setHsn} placeholder="HSN Code" placeholderTextColor="#64748b" />
                            <TextInput style={[styles.input, { flex: 1 }]} value={gst} onChangeText={setGst} placeholder="GST %" keyboardType="decimal-pad" placeholderTextColor="#64748b" />
                        </View>
                        <View style={styles.twoCol}>
                            <TextInput style={[styles.input, { flex: 1 }]} value={cost} onChangeText={setCost} placeholder="Cost ₹" keyboardType="decimal-pad" placeholderTextColor="#64748b" />
                            <TextInput style={[styles.input, { flex: 1 }]} value={price} onChangeText={setPrice} placeholder="Sell ₹" keyboardType="decimal-pad" placeholderTextColor="#64748b" />
                        </View>
                        <View style={styles.twoCol}>
                            <TextInput style={[styles.input, { flex: 1 }]} value={stock} onChangeText={setStock} placeholder="Stock Qty" keyboardType="number-pad" placeholderTextColor="#64748b" />
                            <TextInput style={[styles.input, { flex: 1 }]} value={reorder} onChangeText={setReorder} placeholder="Reorder Level" keyboardType="number-pad" placeholderTextColor="#64748b" />
                        </View>
                        <View style={styles.twoCol}>
                            <Pressable style={styles.cancelBtn} onPress={() => setSkuModal(false)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleSaveSku} disabled={savingSku}>
                                <Text style={styles.saveText}>{savingSku ? 'Saving...' : t('save')}</Text>
                            </Pressable>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </Modal>

            <BarcodeScannerModal
                visible={scannerOpen}
                onScanned={(code) => setBarcode(code)}
                onClose={() => setScannerOpen(false)}
            />

            {/* Single Inbound Purchase Modal */}
            <Modal visible={Boolean(purchaseItem)} transparent animationType="fade" onRequestClose={() => setPurchaseItem(null)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Inbound Purchase · {purchaseItem?.name}</Text>
                        <TextInput style={styles.input} value={invNo} onChangeText={setInvNo} placeholder="Invoice Number *" placeholderTextColor="#64748b" />
                        <TextInput style={styles.input} value={supplier} onChangeText={setSupplier} placeholder="Supplier Name *" placeholderTextColor="#64748b" />
                        <View style={styles.twoCol}>
                            <TextInput style={[styles.input, { flex: 1 }]} value={inQty} onChangeText={setInQty} placeholder="Qty *" keyboardType="number-pad" placeholderTextColor="#64748b" />
                            <TextInput style={[styles.input, { flex: 1 }]} value={inCost} onChangeText={setInCost} placeholder="Unit Cost ₹" keyboardType="decimal-pad" placeholderTextColor="#64748b" />
                        </View>
                        <View style={styles.twoCol}>
                            <Pressable style={styles.cancelBtn} onPress={() => setPurchaseItem(null)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleSavePurchase} disabled={savingPurchase}>
                                <Text style={styles.saveText}>{savingPurchase ? 'Saving...' : 'Add Stock'}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Stock Movement Audit Log Modal */}
            <Modal visible={Boolean(historyItem)} transparent animationType="slide" onRequestClose={() => setHistoryItem(null)}>
                <View style={styles.backdrop}>
                    <View style={[styles.modalCard, { maxHeight: '75%' }]}>
                        <View style={styles.rowBetween}>
                            <Text style={styles.modalTitle}>{historyItem?.name} · Log</Text>
                            <Pressable onPress={() => setHistoryItem(null)}>
                                <Text style={{ color: DarkPalette.textMuted, fontWeight: '700' }}>Close</Text>
                            </Pressable>
                        </View>
                        {loadingTxns ? (
                            <ActivityIndicator color={DarkPalette.primary} style={{ marginVertical: 20 }} />
                        ) : txns.length === 0 ? (
                            <Text style={styles.empty}>No stock movements recorded yet.</Text>
                        ) : (
                            <ScrollView contentContainerStyle={{ gap: 8 }}>
                                {txns.map((txn) => (
                                    <View key={txn.id} style={styles.txnRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.txnType}>
                                                {txn.txn_type.toUpperCase()}
                                                {txn.reference_type ? ` · ${txn.reference_type}` : ''}
                                            </Text>
                                            <Text style={styles.meta}>
                                                {new Date(txn.created_at).toLocaleString()}
                                                {txn.created_by_name ? ` · ${txn.created_by_name}` : ''}
                                            </Text>
                                        </View>
                                        <View style={{ alignItems: 'flex-end' }}>
                                            <Text
                                                style={{
                                                    fontWeight: '800',
                                                    color: txn.qty_change >= 0 ? '#34d399' : '#f87171',
                                                }}
                                            >
                                                {txn.qty_change >= 0 ? `+${txn.qty_change}` : txn.qty_change}
                                            </Text>
                                            <Text style={styles.meta}>Bal {txn.balance_after}</Text>
                                        </View>
                                    </View>
                                ))}
                            </ScrollView>
                        )}
                    </View>
                </View>
            </Modal>

            {/* Supplier Invoice Photo & OCR Modal */}
            <Modal visible={ocrModal} transparent animationType="slide" onRequestClose={() => setOcrModal(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <ScrollView contentContainerStyle={[styles.modalCard, { maxHeight: '90%' }]}>
                        <Text style={styles.modalTitle}>{t('scanInvoiceOcr')}</Text>
                        <View style={styles.twoCol}>
                            <Pressable style={styles.ocrBtn} onPress={() => pickInvoiceImage(true)}>
                                <Text style={styles.ocrBtnText}>Camera</Text>
                            </Pressable>
                            <Pressable style={styles.ocrBtn} onPress={() => pickInvoiceImage(false)}>
                                <Text style={styles.ocrBtnText}>Gallery</Text>
                            </Pressable>
                        </View>
                        {ocrPhotoUri ? (
                            <Image source={{ uri: ocrPhotoUri }} style={{ width: '100%', height: 110, borderRadius: 10 }} />
                        ) : null}
                        <TextInput
                            style={[styles.input, { minHeight: 74, textAlignVertical: 'top' }]}
                            multiline
                            value={ocrRawText}
                            onChangeText={setOcrRawText}
                            placeholder="Paste invoice text (SKU qty cost per line) or parse photo..."
                            placeholderTextColor="#64748b"
                        />
                        <Pressable style={styles.parseBtn} onPress={handleParseOcr} disabled={parsingOcr}>
                            <Text style={styles.parseBtnText}>
                                {parsingOcr ? 'Parsing...' : 'Auto-Match Items from Invoice'}
                            </Text>
                        </Pressable>

                        <View style={styles.twoCol}>
                            <TextInput style={[styles.input, { flex: 1 }]} value={ocrInvNo} onChangeText={setOcrInvNo} placeholder="Invoice # *" placeholderTextColor="#64748b" />
                            <TextInput style={[styles.input, { flex: 1 }]} value={ocrSupplier} onChangeText={setOcrSupplier} placeholder="Supplier *" placeholderTextColor="#64748b" />
                        </View>

                        {ocrLines.map((line, idx) => (
                            <View key={`${line.inventory_id}-${idx}`} style={styles.ocrLine}>
                                <Text style={styles.txnType}>{line.name} ({line.sku})</Text>
                                <View style={styles.twoCol}>
                                    <TextInput
                                        style={[styles.input, { flex: 1 }]}
                                        value={line.qty}
                                        keyboardType="number-pad"
                                        onChangeText={(val) =>
                                            setOcrLines((prev) =>
                                                prev.map((l, i) => (i === idx ? { ...l, qty: val } : l))
                                            )
                                        }
                                        placeholder="Qty"
                                        placeholderTextColor="#64748b"
                                    />
                                    <TextInput
                                        style={[styles.input, { flex: 1 }]}
                                        value={line.unit_cost}
                                        keyboardType="decimal-pad"
                                        onChangeText={(val) =>
                                            setOcrLines((prev) =>
                                                prev.map((l, i) => (i === idx ? { ...l, unit_cost: val } : l))
                                            )
                                        }
                                        placeholder="Unit Cost"
                                        placeholderTextColor="#64748b"
                                    />
                                </View>
                            </View>
                        ))}

                        <View style={styles.twoCol}>
                            <Pressable style={styles.cancelBtn} onPress={() => setOcrModal(false)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleSaveOcrPurchase} disabled={savingOcr}>
                                <Text style={styles.saveText}>
                                    {savingOcr ? 'Saving...' : 'Save Purchase'}
                                </Text>
                            </Pressable>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14 },
    backText: { color: DarkPalette.primary, fontSize: 13, fontWeight: '700' },
    title: { color: DarkPalette.text, fontSize: 21, fontWeight: '800', marginTop: 2 },
    ocrBtn: { backgroundColor: DarkPalette.surfaceMuted, borderWidth: 1, borderColor: DarkPalette.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
    ocrBtnText: { color: '#93c5fd', fontWeight: '700', fontSize: 12 },
    addBtn: { backgroundColor: DarkPalette.primary, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
    addBtnText: { color: '#022c22', fontWeight: '800', fontSize: 12 },
    segment: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 10, backgroundColor: DarkPalette.surface, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: DarkPalette.border },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    segActive: { backgroundColor: DarkPalette.primarySoft },
    segText: { color: DarkPalette.textMuted, fontSize: 12, fontWeight: '700' },
    segTextActive: { color: DarkPalette.primary },
    errorBox: { marginHorizontal: 16, backgroundColor: DarkPalette.dangerSoft, borderColor: DarkPalette.dangerBorder, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
    errorText: { color: DarkPalette.dangerText, fontSize: 13 },
    list: { paddingHorizontal: 16, gap: 10, paddingBottom: 32 },
    empty: { color: DarkPalette.textMuted, textAlign: 'center', marginTop: 32 },
    card: { backgroundColor: DarkPalette.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: DarkPalette.border, gap: 8 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    name: { color: DarkPalette.text, fontSize: 15, fontWeight: '800' },
    meta: { color: DarkPalette.textMuted, fontSize: 12 },
    stockVal: { color: '#34d399', fontSize: 14, fontWeight: '800' },
    actionsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    chipBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: DarkPalette.bg, borderWidth: 1, borderColor: DarkPalette.border },
    chipAccent: { backgroundColor: DarkPalette.primarySoft, borderColor: DarkPalette.primaryBorder },
    chipText: { color: '#cbd5e1', fontSize: 11, fontWeight: '700' },
    backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.72)', justifyContent: 'flex-end' },
    modalCard: { backgroundColor: DarkPalette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, gap: 10, borderTopWidth: 1, borderColor: DarkPalette.border },
    modalTitle: { color: DarkPalette.text, fontSize: 17, fontWeight: '800' },
    twoCol: { flexDirection: 'row', gap: 8 },
    input: { backgroundColor: DarkPalette.bg, borderWidth: 1, borderColor: DarkPalette.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: DarkPalette.text, fontSize: 14 },
    parseBtn: { backgroundColor: '#1e3a8a', borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
    parseBtnText: { color: '#dbeafe', fontWeight: '700', fontSize: 13 },
    ocrLine: { backgroundColor: DarkPalette.bg, padding: 10, borderRadius: 10, gap: 6, borderWidth: 1, borderColor: DarkPalette.border },
    txnRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.12)' },
    txnType: { color: DarkPalette.text, fontSize: 12, fontWeight: '700' },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: DarkPalette.border, alignItems: 'center' },
    cancelText: { color: DarkPalette.textMuted, fontWeight: '700' },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: DarkPalette.primary, alignItems: 'center' },
    saveText: { color: '#022c22', fontWeight: '800' },
});
